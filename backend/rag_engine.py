import os
import re
import json
import uuid
import datetime
from abc import ABC, abstractmethod
from typing import List, Dict, Any, Optional
from pathlib import Path
try:
    import numpy as np
except ImportError:
    np = None

def calc_cosine_similarity(v1: List[float], v2: List[float]) -> float:
    if np is not None:
        arr1 = np.array(v1, dtype=np.float32)
        arr2 = np.array(v2, dtype=np.float32)
        norm1 = np.linalg.norm(arr1)
        norm2 = np.linalg.norm(arr2)
        if norm1 == 0 or norm2 == 0:
            return 0.0
        return float(np.dot(arr1, arr2) / (norm1 * norm2))
    else:
        dot = sum(a * b for a, b in zip(v1, v2))
        norm1 = sum(a * a for a in v1) ** 0.5
        norm2 = sum(b * b for b in v2) ** 0.5
        if norm1 == 0 or norm2 == 0:
            return 0.0
        return dot / (norm1 * norm2)


try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass


TOGETHER_API_KEY = os.getenv("TOGETHER_API_KEY", "")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")


# Path setup for vector storage persistence
BASE_DIR = Path(__file__).resolve().parent
VECTOR_STORE_PATH = BASE_DIR / "generated" / "vector_store.json"
VECTOR_STORE_PATH.parent.mkdir(parents=True, exist_ok=True)


# ==============================================================================
# 1. ABSTRACT CONTRACTS (Decoupled Components / SOLID Design)
# ==============================================================================

class TextSplitter(ABC):
    @abstractmethod
    def split_text(self, raw_content: str, chunk_size: int = 500, overlap_size: int = 100) -> List[str]:
        """Splits raw content into a list of text chunks."""
        pass


class EmbeddingService(ABC):
    @abstractmethod
    def generate_vector(self, input_text: str) -> List[float]:
        """Generates an embedding vector for the input text."""
        pass


class VectorRepository(ABC):
    @abstractmethod
    def insert_document(self, doc_id: str, vector: List[float], text: str, metadata: Dict[str, Any]) -> bool:
        """Inserts a document with vector embedding and metadata."""
        pass

    @abstractmethod
    def find_nearest(self, query_vector: List[float], max_results: int = 3) -> List[Dict[str, Any]]:
        """Finds nearest document chunks based on vector cosine similarity."""
        pass

    @abstractmethod
    def list_documents(self) -> List[Dict[str, Any]]:
        """Lists metadata of all ingested materials."""
        pass


class LanguageModelProvider(ABC):
    @abstractmethod
    def generate_response(
        self,
        system_instruction: str,
        user_context: str,
        response_format: Optional[Dict[str, Any]] = None,
        max_tokens: Optional[int] = None,
    ) -> str:
        """Generates LLM completion based on system instructions and user context."""
        pass


# ==============================================================================
# 2. CONCRETE IMPLEMENTATIONS
# ==============================================================================

class SemanticParagraphSplitter(TextSplitter):
    """Splits text by paragraphs/sentences while respecting max chunk size and overlap."""
    def split_text(self, raw_content: str, chunk_size: int = 500, overlap_size: int = 100) -> List[str]:
        if not raw_content or not raw_content.strip():
            return []
        
        paragraphs = [p.strip() for p in raw_content.split("\n\n") if p.strip()]
        chunks = []
        current_chunk = ""

        for paragraph in paragraphs:
            if len(current_chunk) + len(paragraph) + 2 <= chunk_size:
                current_chunk = f"{current_chunk}\n\n{paragraph}".strip()
            else:
                if current_chunk:
                    chunks.append(current_chunk)
                # Handle oversized paragraphs by line splitting
                if len(paragraph) > chunk_size:
                    sub_lines = paragraph.split(". ")
                    sub_chunk = ""
                    for line in sub_lines:
                        if len(sub_chunk) + len(line) + 2 <= chunk_size:
                            sub_chunk = f"{sub_chunk}. {line}".strip(". ")
                        else:
                            if sub_chunk:
                                chunks.append(sub_chunk)
                            sub_chunk = line
                    if sub_chunk:
                        current_chunk = sub_chunk
                else:
                    current_chunk = paragraph

        if current_chunk:
            chunks.append(current_chunk)

        # Add overlap if requested
        if overlap_size > 0 and len(chunks) > 1:
            overlapped_chunks = []
            for i in range(len(chunks)):
                if i == 0:
                    overlapped_chunks.append(chunks[i])
                else:
                    prev_tail = chunks[i - 1][-overlap_size:]
                    overlapped_chunks.append(f"... {prev_tail}\n{chunks[i]}")
            return overlapped_chunks

        return chunks


class GeminiEmbeddingProvider(EmbeddingService):
    """Generates embedding vectors using Google Gemini GenAI SDK."""
    def __init__(self, api_key: str = None, model: str = "gemini-embedding-001"):
        self.api_key = api_key or GEMINI_API_KEY
        self.model = model
        self.client = None
        if self.api_key:
            try:
                from google import genai
                self.client = genai.Client(api_key=self.api_key)
            except Exception as e:
                print(f"[RAG] Failed to initialize Gemini client: {e}")


    def generate_vector(self, input_text: str) -> List[float]:
        if self.client:
            try:
                response = self.client.models.embed_content(
                    model=self.model,
                    contents=input_text
                )
                if response and response.embeddings and len(response.embeddings) > 0:
                    return response.embeddings[0].values
            except Exception as e:
                print(f"[RAG] Gemini Embedding API error: {e}. Using deterministic fallback vector.")

        # Deterministic lightweight fallback embedding (dim = 768 to match typical Gemini dimension)
        if np is not None:
            np.random.seed(abs(hash(input_text)) % (2**32))
            random_vec = np.random.randn(768).astype(np.float32)
            norm = np.linalg.norm(random_vec)
            return (random_vec / norm).tolist() if norm > 0 else random_vec.tolist()
        else:
            import random
            random.seed(abs(hash(input_text)))
            vec = [random.uniform(-1, 1) for _ in range(768)]
            norm = sum(x*x for x in vec) ** 0.5
            return [x / norm for x in vec] if norm > 0 else vec


class LocalizedVectorRepository(VectorRepository):
    """Local vector repository using cosine similarity and persistent JSON storage."""
    def __init__(self, storage_path: Path = VECTOR_STORE_PATH):
        self.storage_path = storage_path
        self.documents: List[Dict[str, Any]] = []
        self._load_store()

    def _load_store(self):
        if self.storage_path.exists():
            try:
                with open(self.storage_path, "r", encoding="utf-8") as f:
                    self.documents = json.load(f)
            except Exception as e:
                print(f"[RAG] Failed to load vector store: {e}")
                self.documents = []

    def _save_store(self):
        try:
            with open(self.storage_path, "w", encoding="utf-8") as f:
                json.dump(self.documents, f, indent=2)
        except Exception as e:
            print(f"[RAG] Failed to persist vector store: {e}")

    def insert_document(self, doc_id: str, vector: List[float], text: str, metadata: Dict[str, Any]) -> bool:
        doc = {
            "id": doc_id,
            "vector": vector,
            "text": text,
            "metadata": metadata,
            "created_at": datetime.datetime.now().isoformat()
        }
        self.documents.append(doc)
        self._save_store()
        return True

    def find_nearest(self, query_vector: List[float], max_results: int = 3) -> List[Dict[str, Any]]:
        if not self.documents or not query_vector:
            return []

        scored_docs = []
        for doc in self.documents:
            similarity = calc_cosine_similarity(query_vector, doc["vector"])
            scored_docs.append((similarity, doc))

        scored_docs.sort(key=lambda x: x[0], reverse=True)
        top_matches = scored_docs[:max_results]
        
        results = []
        for score, doc in top_matches:
            results.append({
                "score": score,
                "text": doc["text"],
                "metadata": doc["metadata"],
                "id": doc["id"]
            })
        return results


    def list_documents(self) -> List[Dict[str, Any]]:
        sources = {}
        for doc in self.documents:
            meta = doc.get("metadata", {})
            source_name = meta.get("source", "Unknown Material")
            filename = meta.get("filename", source_name)
            if source_name not in sources:
                sources[source_name] = {
                    "source": source_name,
                    "filename": filename,
                    "chunk_count": 0,
                    "created_at": doc.get("created_at")
                }
            sources[source_name]["chunk_count"] += 1

        return list(sources.values())

    def delete_documents_by_filename(self, filename: str) -> int:
        original_count = len(self.documents)
        self.documents = [
            document
            for document in self.documents
            if document.get("metadata", {}).get("filename") != filename
        ]
        deleted_count = original_count - len(self.documents)
        if deleted_count:
            self._save_store()
        return deleted_count

    def delete_documents_by_material(self, identifier: str) -> int:
        original_count = len(self.documents)
        self.documents = [
            document
            for document in self.documents
            if document.get("metadata", {}).get("filename") != identifier
            and document.get("metadata", {}).get("source") != identifier
        ]
        deleted_count = original_count - len(self.documents)
        if deleted_count:
            self._save_store()
        return deleted_count


class GeminiLLMProvider(LanguageModelProvider):
    """Generates LLM responses using Google Gemini GenAI SDK with legacy fallback."""
    def __init__(self, api_key: str = None, model: str = "gemini-2.0-flash"):
        self.api_key = api_key or GEMINI_API_KEY
        self.model = model
        self.client = None
        self.legacy_model = None
        if self.api_key:
            try:
                from google import genai
                self.client = genai.Client(api_key=self.api_key)
            except Exception:
                pass
            try:
                import google.generativeai as legacy_genai
                legacy_genai.configure(api_key=self.api_key)
                self.legacy_model = legacy_genai.GenerativeModel(self.model)
            except Exception as e:
                print(f"[RAG] Failed to initialize Gemini LLM client: {e}")

    def generate_response(
        self,
        system_instruction: str,
        user_context: str,
        response_format: Optional[Dict[str, Any]] = None,
        max_tokens: Optional[int] = None,
    ) -> str:
        prompt = f"SYSTEM:\n{system_instruction}\n\nUSER:\n{user_context}"
        if self.client:
            try:
                from google.genai import types
                response = self.client.models.generate_content(
                    model=self.model,
                    contents=user_context,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        temperature=0.7,
                        max_output_tokens=max_tokens,
                    )
                )
                if response and response.text:
                    return response.text
            except Exception as e:
                print(f"[RAG] New Gemini API error: {e}. Trying legacy model...")

        if self.legacy_model:
            try:
                resp = self.legacy_model.generate_content(prompt)
                if resp and resp.text:
                    return resp.text
            except Exception as e:
                print(f"[RAG] Legacy Gemini API error: {e}")

        return "LLM Response Generation Fallback: Unable to reach Gemini API."


class TogetherLLMProvider(LanguageModelProvider):
    """Generates LLM responses using Together AI API."""
    def __init__(self, api_key: str = None, model: str = "meta-llama/Llama-3.3-70B-Instruct-Turbo"):
        self.api_key = api_key or os.getenv("TOGETHER_API_KEY", "")
        self.model = model

    def generate_response(
        self,
        system_instruction: str,
        user_context: str,
        response_format: Optional[Dict[str, Any]] = None,
        max_tokens: Optional[int] = None,
    ) -> str:
        import requests
        
        url = "https://api.together.xyz/v1/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        }
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_instruction},
                {"role": "user", "content": user_context}
            ],
            "temperature": 0.7
        }
        if response_format:
            payload["response_format"] = response_format
            payload["temperature"] = 0.2
        if max_tokens:
            payload["max_tokens"] = max_tokens

        try:
            response = requests.post(url, headers=headers, json=payload, timeout=120)
            response.raise_for_status()
            data = response.json()
            return data["choices"][0]["message"]["content"]
        except Exception as e:
            error_details = ""
            if hasattr(e, "response") and e.response is not None:
                error_details = e.response.text
            print(f"[RAG] Together API error: {e}. Details: {error_details}")
            return "LLM Response Generation Fallback: Unable to reach Together API."

# ==============================================================================
# 3. CORE WORKFLOW ENGINE (Dependency Injection Architecture)
# ==============================================================================

class RAGLearningMaterialEngine:
    """Standardized RAG Engine orchestrating Online Learning Material ingestion,

    vector similarity search, and LLM Flashcard/Lesson Log generation.
    """
    def __init__(
        self,
        embedder: EmbeddingService,
        vector_db: VectorRepository,
        llm: LanguageModelProvider
    ):
        self.embedder = embedder
        self.vector_db = vector_db
        self.llm = llm

    # PHASE A: Online Learning Material Ingestion
    def ingest_learning_material(
        self,
        title: str,
        raw_content: str,
        filename: Optional[str] = None,
        splitter: Optional[TextSplitter] = None
    ) -> Dict[str, Any]:

        if splitter is None:
            splitter = SemanticParagraphSplitter()

        chunks = splitter.split_text(raw_content, chunk_size=500, overlap_size=100)
        ingested_count = 0

        for chunk in chunks:
            vector = self.embedder.generate_vector(chunk)
            unique_id = f"doc-{uuid.uuid4().hex[:10]}"
            success = self.vector_db.insert_document(
                doc_id=unique_id,
                vector=vector,
                text=chunk,
                metadata={"source": title, "filename": filename or title, "length": len(chunk)}
            )
            if success:
                ingested_count += 1

        return {
            "title": title,
            "filename": filename or title,
            "chunks_created": len(chunks),
            "chunks_ingested": ingested_count,
            "status": "success"
        }

    # PHASE B: RAG Flashcards Generation
    def generate_flashcards(self, teacher_input: Dict[str, Any]) -> Dict[str, Any]:
        subject = teacher_input.get("subject", "General")
        grade_level = teacher_input.get("grade_level", "Grade 3")
        topic = teacher_input.get("topic", "Learning Materials Focus")
        duration = teacher_input.get("duration", 15)

        # 1. Derive depth tier and retrieval count from duration.
        #    Longer sessions pull more RAG chunks so the LLM has richer
        #    learning-material context to build a comprehensive deck from.
        if duration <= 10:
            depth_tier = "SHORT"
            max_chunks = 3
            depth_guidance = (
                f"DEPTH TIER: SHORT SESSION ({duration} min)\n"
                "This is a brief session. Generate a tight, focused deck covering ONLY "
                "the single most essential concept(s) of the topic.\n"
                "- Aim for approximately 4-6 slides.\n"
                "- Every slide must be immediately actionable - no preamble or warm-up filler.\n"
                "- Prefer 'static' cards for the core definition, and 1-2 'flippable' cards for quick active recall.\n"
                "- Keep descriptions concise: 1-3 sentences max per slide.\n"
                "- Do NOT expand into sub-topics, examples, or edge cases - the time does not allow for it.\n"
            )
        elif duration <= 20:
            depth_tier = "MEDIUM"
            max_chunks = 5
            depth_guidance = (
                f"DEPTH TIER: MEDIUM SESSION ({duration} min)\n"
                "This is a standard-length session. Generate a well-rounded deck that covers "
                "the core concept AND provides concrete illustrative examples.\n"
                "- Aim for approximately 7-10 slides.\n"
                "- Structure: 1 overview card -> key concept cards -> at least 2 worked examples -> "
                "2-3 'flippable' active-recall cards.\n"
                "- Descriptions may be 2-5 sentences with enough detail for independent student understanding.\n"
                "- You MAY introduce 1-2 closely related sub-topics if they are directly covered "
                "in the learning materials context.\n"
            )
        elif duration <= 35:
            depth_tier = "STANDARD_DEEP"
            max_chunks = 7
            depth_guidance = (
                f"DEPTH TIER: STANDARD-DEEP SESSION ({duration} min)\n"
                "This is a longer session demanding comprehensive coverage. Go in-depth on the topic "
                "and address its full scope as covered in the learning materials.\n"
                "- Aim for approximately 11-16 slides.\n"
                "- Structure: 1 intro/overview -> all major concept cards -> multiple worked examples -> "
                "sub-topic breakdowns -> common misconceptions or 'watch out' cards -> "
                "a set of flippable Q&A review cards at the end.\n"
                "- Descriptions should be fully explanatory: 3-6 sentences where needed.\n"
                "- Actively draw from ALL retrieved learning materials context passages. "
                "Do not leave material unaddressed if it is relevant to the topic.\n"
                "- Use a mix of 'static' and 'flippable' card modes strategically throughout.\n"
            )
        else:
            depth_tier = "DEEP_COMPREHENSIVE"
            max_chunks = 10
            depth_guidance = (
                f"DEPTH TIER: DEEP / COMPREHENSIVE SESSION ({duration} min)\n"
                "This is an extended, in-depth teaching session. The deck must be exhaustive and "
                "cover the topic from foundational understanding to advanced application, all grounded "
                "directly in the uploaded learning materials.\n"
                "- Aim for approximately 17-25 slides (or as many as needed for full coverage).\n"
                "- Structure: conceptual intro -> detailed concept exposition -> multiple worked examples -> "
                "sub-topic deep-dives -> edge cases and nuances -> real-world/practical application cards -> "
                "misconception-busting cards -> comprehensive flippable review set at the end.\n"
                "- Every slide should be rich and detailed. Do not truncate or summarize away important ideas.\n"
                "- Exhaustively mine ALL retrieved learning materials context passages. "
                "If a passage contains detail relevant to the topic, it MUST appear in the deck.\n"
                "- Maximise the number of 'flippable' active-recall cards in the review section. "
                "This session has time for full mastery-check coverage.\n"
            )

        # 2. Build Query & Retrieve Context (chunk count scaled by depth tier)
        search_query = f"{subject} {grade_level} {topic}"
        query_vector = self.embedder.generate_vector(search_query)
        all_chunks = self.vector_db.find_nearest(query_vector, max_results=max_chunks)

        # --- Similarity threshold guard (mirrors the chat endpoint) ---
        # Only accept chunks that are genuinely relevant to the topic.
        similarity_threshold = teacher_input.get("similarity_threshold", 0.65)
        retrieved_chunks = [
            c for c in all_chunks
            if c.get("score", 0) >= similarity_threshold
        ]
        print(f"[RAG Flashcards] {len(all_chunks)} chunks retrieved, "
              f"{len(retrieved_chunks)} passed threshold {similarity_threshold}")

        # --- Source tracking ---
        internal_sources = []
        web_sources = []
        used_web_knowledge = False

        if retrieved_chunks:
            # Internal library path
            context_text = "\n---\n".join(c["text"] for c in retrieved_chunks)
            seen = set()
            for chunk in retrieved_chunks:
                meta = chunk.get("metadata", {})
                name = meta.get("source", "")
                fname = meta.get("filename", "")
                if name and name not in seen:
                    seen.add(name)
                    internal_sources.append({
                        "title": name,
                        "filename": fname,
                        "download_url": f"/api/library/download/{fname}" if fname else None,
                        "type": "internal"
                    })
        else:
            # Web fallback path — retrieve live web context via DuckDuckGo
            used_web_knowledge = True
            web_search_fn = teacher_input.get("web_search_fn")
            web_results = web_search_fn(search_query) if callable(web_search_fn) else []
            if web_results:
                context_text = "\n---\n".join(
                    f"Source: {r['title']}\nURL: {r['url']}\nContent: {r['snippet']}"
                    for r in web_results
                )
                web_sources = [{"title": r["title"], "url": r["url"], "type": "web"} for r in web_results]
                print(f"[RAG Flashcards] No relevant library chunks — using {len(web_results)} web results.")
            else:
                context_text = "No specific context available. Use well-established Grade 3 DepEd curriculum knowledge."
                print("[RAG Flashcards] No library chunks and web search returned nothing — using general knowledge.")


        # 3. Formulate Prompt
        system_instruction = (
            "You are an expert Grade 3 Educational Content Designer specialising in DepEd Philippines curriculum.\n\n"

            "=== SOURCE OF TRUTH ===\n"
            "You must generate flashcards grounded in the provided LEARNING MATERIALS CONTEXT. "
            "The context is the primary source of truth.\n"
            "CONTEXT AUGMENTATION RULE: If the LEARNING MATERIALS CONTEXT does not contain enough detail "
            "for a student to fully grasp the topic, you MAY carefully supplement with well-established, "
            "Grade 3-appropriate public knowledge. Augmented content must:\n"
            "  - Be strictly aligned to the Grade 3 DepEd curriculum.\n"
            "  - Be pedagogically sound, factually correct, and age-appropriate.\n"
            "  - Still be filtered through the teacher's stated Topic / Focus.\n\n"

            "=== INTENT PARSING ===\n"
            "Read the teacher's Topic / Focus prompt holistically and intelligently determine the intended "
            "weight distribution of the flashcard deck:\n"
            "  - If the teacher says 'focus on X', then X should dominate the deck.\n"
            "  - If the teacher says 'quick review of Y while focusing on X', X still dominates but you must "
            "include a proportionally small set of cards for Y (e.g. 1–2 cards) as a brief orienting review.\n"
            "  - Adapt the proportion flexibly based on the teacher's exact wording and intent. "
            "Never treat two topics as equal unless the prompt explicitly requests that.\n\n"

            "=== DECK TITLE RULE ===\n"
            "Generate a clean, descriptive, professional deck title. "
            "NEVER use the teacher's raw prompt verbatim as the title. "
            "The title must summarise the primary topic clearly (e.g. 'Addition with Carrying — Grade 3 Mathematics').\n\n"

            "=== STRICT TOPIC CONSTRAINT ===\n"
            "The flashcards MUST focus ONLY on the teacher's stated Topic / Focus. "
            "Completely ignore any information from the learning materials that is unrelated to the topic.\n\n"

            f"=== DURATION-DRIVEN DEPTH ===\n"
            f"{depth_guidance}\n"
            "CRITICAL: The allotted duration is the single most important constraint governing the SIZE and DEPTH "
            "of this deck. A teacher allocating more time expects more thorough, comprehensive coverage - not "
            "the same deck padded with filler. Every additional minute of duration must translate to meaningfully "
            "deeper content drawn from the learning materials.\n\n"

            "=== PEDAGOGICAL & FORMATTING RULES ===\n"
            "- Content must be highly intuitive, concise, and straight to the point.\n"
            "- For Math or logic problems, break down the solution step-by-step so students can follow the logic visually.\n"
            "- For all mathematical expressions, equations, and numbers in operations, encode them using LaTeX math delimiters: "
            "use $...$ for inline math (e.g. $3 + 4 = 7$) and $$...$$ for block/display math (e.g. a multi-step solution). "
            "This is critical — it enables proper math font rendering on-screen.\n"
            "- Strategically decide card_mode:\n"
            "  * Use 'static' for overviews, concept explanations, step-by-step solutions, or introductory content.\n"
            "  * Use 'flippable' for Q&A, active recall, vocabulary/definition pairs, or problem → answer cards.\n\n"

            "=== OUTPUT FORMAT ===\n"
            "Return ONLY valid JSON. No explanatory text before or after. Matching this exact structure:\n"
            "{\n"
            '  "title": "Clean Descriptive Title Here",\n'
            '  "subject": "...",\n'
            '  "grade": "...",\n'
            '  "slides": [\n'
            '    {"slide": 1, "card_mode": "static", "heading": "...", "subheading": "...", "description": "..."},\n'
            '    {"slide": 2, "card_mode": "flippable", "heading": "...", "subheading": "...", "description_unflip": "...", "description_flip": "..."}\n'
            '  ]\n'
            "}"
        )

        user_prompt = (
            f"LEARNING MATERIALS CONTEXT:\n{context_text}\n\n"
            f"TEACHER CONDITIONS:\n"
            f"- Subject: {subject}\n"
            f"- Grade Level: {grade_level}\n"
            f"- Topic / Focus: {topic}\n"
            f"- Allotted Duration: {duration} minutes\n"
            f"- Depth Tier: {depth_tier}\n"
        )

        # 3. Generate JSON via LLM
        # Scale max_tokens by depth tier so large decks are never truncated.
        # Ensure max_tokens + input_tokens <= 8192 (Together AI limit for Llama 3)
        # 25 slides typically consume ~2000-2500 tokens of JSON.
        _tier_tokens = {
            "SHORT": 1000,
            "MEDIUM": 2000,
            "STANDARD_DEEP": 3000,
            "DEEP_COMPREHENSIVE": 4000,
        }
        deck_max_tokens = _tier_tokens.get(depth_tier, 2000)
        raw_response = self.llm.generate_response(system_instruction, user_prompt, max_tokens=deck_max_tokens)

        # 4. Clean and Parse JSON — multi-stage robust extractor
        def _extract_json(text: str) -> Dict[str, Any]:
            """
            Stage 1 – Strip markdown code fences.
            Stage 2 – Extract the outermost {...} object to ignore any preamble /
                       postamble text that the model may have emitted.
            Stage 3 – Sanitise literal newline / tab characters that appear inside
                       JSON string values (a common cause of 'Expecting , delimiter'
                       errors), then attempt json.loads.
            """
            # Stage 1: remove markdown fences
            s = text.strip()
            s = re.sub(r"^```(?:json)?\s*", "", s, flags=re.IGNORECASE)
            s = re.sub(r"\s*```$", "", s)
            s = s.strip()

            # Stage 2: extract the outermost {...} JSON object
            brace_match = re.search(r"\{[\s\S]*\}", s)
            if brace_match:
                s = brace_match.group(0)

            # Stage 3a: try a direct parse first (happy path)
            try:
                return json.loads(s)
            except json.JSONDecodeError:
                pass

            # Stage 3b: sanitise unescaped literal newlines / tabs inside strings.
            # We walk the string character-by-character so we only touch characters
            # that are genuinely inside a JSON string value.
            sanitised = []
            in_string = False
            escape_next = False
            for ch in s:
                if escape_next:
                    sanitised.append(ch)
                    escape_next = False
                    continue
                if ch == "\\":
                    escape_next = True
                    sanitised.append(ch)
                    continue
                if ch == "\"":
                    in_string = not in_string
                    sanitised.append(ch)
                    continue
                if in_string:
                    if ch == "\n":
                        sanitised.append("\\n")
                    elif ch == "\r":
                        sanitised.append("\\r")
                    elif ch == "\t":
                        sanitised.append("\\t")
                    else:
                        sanitised.append(ch)
                else:
                    sanitised.append(ch)

            return json.loads("".join(sanitised))

        try:
            deck_data = _extract_json(raw_response)
            deck_data["id"] = f"fc-{uuid.uuid4().hex[:8]}"
            deck_data["created_at"] = datetime.datetime.now().isoformat()
            deck_data["retrieved_context_count"] = len(retrieved_chunks)
            deck_data["sources"] = internal_sources
            deck_data["web_sources"] = web_sources
            deck_data["used_web_knowledge"] = used_web_knowledge
            return deck_data
        except Exception as e:
            # Log the raw response for diagnostics so the failure is traceable
            preview = raw_response[:500].replace("\n", " ") if raw_response else "<empty>"
            print(f"[RAG] JSON Parse fallback for flashcards: {e}")
            print(f"[RAG] Raw LLM response preview: {preview}")

        # Structured Fallback Deck grounded on retrieved chunks
        first_snippet = retrieved_chunks[0]["text"] if retrieved_chunks else "Core definitions from online learning materials."
        return {
            "id": f"fc-{uuid.uuid4().hex[:8]}",
            "title": f"{topic} ({subject})",
            "subject": subject,
            "grade": grade_level,
            "created_at": datetime.datetime.now().isoformat(),
            "retrieved_context_count": len(retrieved_chunks),
            "sources": internal_sources,
            "web_sources": web_sources,
            "used_web_knowledge": used_web_knowledge,
            "slides": [
                {
                    "slide": 1,
                    "card_mode": "static",
                    "heading": topic,
                    "subheading": "Key Materials Overview",
                    "description": first_snippet[:300]
                },
                {
                    "slide": 2,
                    "card_mode": "flippable",
                    "heading": "Concept Check",
                    "subheading": "Application Question",
                    "description_unflip": f"Based on the online learning materials for {topic}, what is the main rule?",
                    "description_flip": "Apply the principles detailed in the uploaded reference notes."
                }
            ]
        }

    # PHASE C: RAG Lesson Log Generation
    def generate_lesson_log(self, teacher_input: Dict[str, Any]) -> str:
        subject = teacher_input.get("subject", "General")
        grade_level = teacher_input.get("grade_level", "Grade 3")
        topic = teacher_input.get("topic", "General Topic")
        duration = teacher_input.get("duration_days", 3)
        region = teacher_input.get("target_region", "National")

        search_query = f"{subject} {topic} {grade_level}"
        query_vector = self.embedder.generate_vector(search_query)
        retrieved_chunks = self.vector_db.find_nearest(query_vector, max_results=3)

        context_text = "\n---\n".join([item["text"] for item in retrieved_chunks]) if retrieved_chunks else "No specific materials uploaded."

        system_instruction = (
            "You are an expert DepEd Curriculum Specialist. "
            "Generate a Daily Lesson Log (DLL) aligned with the MATATAG Framework grounded on the retrieved learning materials context."
        )

        user_prompt = (
            f"LEARNING MATERIALS CONTEXT:\n{context_text}\n\n"
            f"TEACHER INPUT:\n"
            f"- Grade Level: {grade_level}\n"
            f"- Subject: {subject}\n"
            f"- Topic: {topic}\n"
            f"- Duration: {duration} Days\n"
            f"- Target Region: {region}"
        )

        return self.llm.generate_response(system_instruction, user_prompt)


# Standardized Architecture Alias
StandardizedCurriculumEngine = RAGLearningMaterialEngine

