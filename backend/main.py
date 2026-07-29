import sys
import os
import json
import re
import uuid
import datetime
import io
import re
import requests
from typing import List, Optional, Dict, Any
from pathlib import Path
from urllib.parse import unquote
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Body, File, UploadFile, Form
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# --- Module path so scheduler_engine is importable ---
BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from scheduler_engine import (
    extract_bow_topics,
    extract_calendar_events,
    generate_schedule_custom_algorithm,
)

load_dotenv()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")

# --- Storage: backend/storage/schedules/ ---
STORAGE_DIR = BASE_DIR / "storage" / "schedules"
FLASHCARDS_DIR = BASE_DIR / "generated" / "flashcards"
MATERIALS_DIR = BASE_DIR / "storage" / "materials"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)
FLASHCARDS_DIR.mkdir(parents=True, exist_ok=True)
MATERIALS_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="Teacher Assistant AI API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Gemini client initialisation ---
genai_client = None
if GEMINI_API_KEY and GEMINI_API_KEY != "your_gemini_api_key_here":
    try:
        from google import genai
        genai_client = genai.Client(api_key=GEMINI_API_KEY)
    except ImportError:
        try:
            import google.generativeai as legacy_genai
            legacy_genai.configure(api_key=GEMINI_API_KEY)
            genai_client = "legacy"
        except ImportError:
            genai_client = None


# ===========================================================================
# Pydantic models
# ===========================================================================
class FlashcardsRequest(BaseModel):
    topic: Optional[str] = None
    selected_materials: Optional[List[str]] = []
    subject: str = "Mathematics"
    grade_level: str = "Grade 3"
    duration: Optional[int] = 15


class ChatMessage(BaseModel):
    role: str  # "user" or "assistant"
    text: str


class ChatRequest(BaseModel):
    message: str
    history: Optional[List[ChatMessage]] = []
    subject: str = "General"
    grade_level: str = "Grade 3"


class ChatTitleRequest(BaseModel):
    message: str


# ===========================================================================
# ROOT
# ===========================================================================
@app.get("/")
def root():
    return {
        "message": "Teacher Assistant AI API v2 is running",
        "api_key_configured": bool(GEMINI_API_KEY and GEMINI_API_KEY != "your_gemini_api_key_here"),
    }


# ===========================================================================
# POST /api/schedule/generate
# Accepts multipart form with bow_file + calendar_file + form fields.
# ===========================================================================
@app.post("/api/schedule/generate")
async def generate_schedule(
    sy_start_date: str = Form("2026-07-02"),
    sy_end_date: str = Form("2026-10-30"),
    section_name: str = Form("3-Mabait"),
    subject: str = Form("General"),
    teacher_schedule: Optional[str] = Form(None),
    bow_file: Optional[UploadFile] = File(None),
    calendar_file: Optional[UploadFile] = File(None),
):
    # ── 1. BOW PDF extraction ──────────────────────────────────────────────
    if not bow_file:
        raise HTTPException(
            status_code=400,
            detail="Operation Cancelled: A Budget of Work (BOW) PDF file is required.",
        )

    pdf_bytes = await bow_file.read()
    bow_topics = extract_bow_topics(genai_client, pdf_bytes, bow_file.filename)

    if not bow_topics:
        raise HTTPException(
            status_code=400,
            detail="Failed to extract lesson topics from the BOW PDF. "
                   "Please ensure it contains a properly formatted Budget of Work table.",
        )

    # ── 2. Class Calendar extraction (optional) ────────────────────────────
    blacklisted_dates: Dict[str, Any] = {}
    if calendar_file:
        cal_bytes = await calendar_file.read()
        blacklisted_dates = extract_calendar_events(
            genai_client,
            cal_bytes,
            calendar_file.filename,
            calendar_file.content_type or "image/png",
        )

    # ── 3. Parse teacher schedule JSON ─────────────────────────────────────
    t_sched: Dict[str, Any] = {}
    if teacher_schedule:
        try:
            t_sched = json.loads(teacher_schedule)
        except Exception:
            pass

    # Defaults: Mon–Fri 13:30–14:30, Sat–Sun off
    if not t_sched:
        t_sched = {
            d: {"enabled": True, "time_start": "13:30", "time_end": "14:30"}
            for d in ("monday", "tuesday", "wednesday", "thursday", "friday")
        }
        t_sched["saturday"] = {"enabled": False, "time_start": "08:00", "time_end": "09:00"}
        t_sched["sunday"] = {"enabled": False, "time_start": "08:00", "time_end": "09:00"}

    # ── 4. Run custom scheduling algorithm ─────────────────────────────────
    try:
        schedule = generate_schedule_custom_algorithm(
            sy_start_date_str=sy_start_date,
            sy_end_date_str=sy_end_date,
            teacher_schedule=t_sched,
            bow_topics=bow_topics,
            blacklisted_dates=blacklisted_dates,
            section_name=section_name,
            subject=subject,
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Schedule generation error: {exc}")

    # ── 5. Persist to backend/storage/schedules/ ───────────────────────────
    filepath = STORAGE_DIR / f"{schedule['schedule_id']}.json"
    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(schedule, f, indent=2)

    return schedule


# ===========================================================================
# GET /api/schedule  – list all saved schedules
# ===========================================================================
@app.get("/api/schedule")
def list_schedules():
    schedules = []
    for file in sorted(STORAGE_DIR.glob("*.json"), reverse=True):
        try:
            data = json.loads(file.read_text(encoding="utf-8"))
            schedules.append({
                "filename": file.name,
                "schedule_id": data.get("schedule_id", file.stem),
                "section": data.get("section", "N/A"),
                "subject": data.get("subject", "N/A"),
                "generated_at": data.get("generated_at", ""),
                "total_events": data.get("total_events", len(data.get("events", []))),
                "school_year": data.get("school_year", {}),
            })
        except Exception:
            pass
    return schedules


# ===========================================================================
# GET /api/schedule/{schedule_id}  – fetch one schedule
# ===========================================================================
@app.get("/api/schedule/{schedule_id}")
def get_schedule(schedule_id: str):
    # Accept both raw ID and filename
    path = STORAGE_DIR / schedule_id
    if not path.exists():
        path = STORAGE_DIR / f"{schedule_id}.json"
    if not path.exists():
        raise HTTPException(status_code=404, detail="Schedule not found.")
    return json.loads(path.read_text(encoding="utf-8"))


# ===========================================================================
# PUT /api/schedule/{schedule_id}  – update (after UI edits / drag-and-drop)
# ===========================================================================
@app.put("/api/schedule/{schedule_id}")
def update_schedule(schedule_id: str, updated_data: Dict[str, Any] = Body(...)):
    path = STORAGE_DIR / schedule_id
    if not path.exists():
        path = STORAGE_DIR / f"{schedule_id}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(updated_data, f, indent=2)
    return {"message": "Schedule updated successfully.", "schedule_id": schedule_id}


# ===========================================================================
# DELETE /api/schedule/{schedule_id}
# ===========================================================================
@app.delete("/api/schedule/{schedule_id}")
def delete_schedule(schedule_id: str):
    path = STORAGE_DIR / schedule_id
    if not path.exists():
        path = STORAGE_DIR / f"{schedule_id}.json"
    if path.exists():
        path.unlink()
    return {"message": "Schedule deleted."}


# --- RAG Engine Instance ---
from rag_engine import (
    StandardizedCurriculumEngine,
    SemanticParagraphSplitter,
    GeminiEmbeddingProvider,
    LocalizedVectorRepository,
    TogetherLLMProvider,
)

# Instantiate concrete RAG components (SOLID Dependency Injection)
rag_embedder = GeminiEmbeddingProvider()
rag_vector_db = LocalizedVectorRepository()
rag_llm = TogetherLLMProvider()
rag_splitter = SemanticParagraphSplitter()

# Core RAG Curriculum Engine
curriculum_engine = StandardizedCurriculumEngine(
    embedder=rag_embedder,
    vector_db=rag_vector_db,
    llm=rag_llm
)


RAG_SIMILARITY_THRESHOLD = 0.65


def search_web_ddg(query: str, max_results: int = 5) -> List[Dict[str, str]]:
    """Search the web using duckduckgo_search library."""
    # Domains that are search engines or homepages that don't contain actual content
    BLOCKLIST = {
        "google.com", "bing.com", "search.yahoo.com", "yahoo.com",
        "duckduckgo.com", "ask.com", "yandex.com", "baidu.com",
        "search.google.com", "accounts.google.com"
    }

    try:
        from ddgs import DDGS
        raw = DDGS().text(query, max_results=max_results * 3)  # over-fetch so we have room after filtering
    except Exception as exc:
        print(f"[Chat] Web search failed: {exc}")
        return []

    formatted_results = []
    for item in (raw or []):
        url = item.get("href", "")
        snippet = item.get("body", "").strip()
        title = item.get("title", "")

        # Skip results that are empty or from blocked domains
        if not url or not snippet:
            continue
        try:
            from urllib.parse import urlparse
            domain = urlparse(url).netloc.replace("www.", "")
        except Exception:
            domain = ""
        if domain in BLOCKLIST:
            continue

        formatted_results.append({
            "title": title,
            "url": url,
            "snippet": snippet,
        })

        if len(formatted_results) >= max_results:
            break

    return formatted_results


@app.post("/api/chat/title")
async def chat_title_endpoint(req: ChatTitleRequest):
    user_message = req.message.strip()
    if not user_message:
        return {"title": "New Conversation"}

    try:
        title = rag_llm.generate_response(
            "You are a helpful assistant. Summarize the user's prompt into a concise 3-5 word title for a chat history log. Do not use quotes, punctuation, or extra conversational text. Capitalize it like a title.",
            user_message
        )
        # Clean up any quotes or trailing punctuation the LLM might have added
        title = title.strip(' "\'.')
        return {"title": title}
    except Exception as exc:
        print(f"[Chat Title] Failed to generate title: {exc}")
        return {"title": "New Conversation"}


@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest):
    user_message = req.message.strip()
    if not user_message:
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    if "flashcard" in user_message.lower():
        intent_raw = rag_llm.generate_response(
            (
                "You are a flashcard intent extractor. Analyse the user message and return a JSON object with EXACTLY these keys:\n"
                "  \"topic\"           – the subject/topic to make flashcards about (string). If none, use null.\n"
                "  \"duration_minutes\" – the session duration in minutes if the user specifies it (integer). If not mentioned, use null.\n"
                "  \"card_count\"      – the number of cards/slides requested if the user specifies it (integer). If not mentioned, use null.\n"
                "Rules:\n"
                "- If the user is NOT asking to generate flashcards, return {\"topic\": null, \"duration_minutes\": null, \"card_count\": null}.\n"
                "- Extract time cues: '10 minutes', 'half an hour', '45-min session', 'quick', 'brief', 'long', 'comprehensive'.\n"
                "  Map qualitative words: quick/brief → 10, standard → 15, long/detailed → 30, comprehensive/thorough → 45.\n"
                "- Extract card cues: '5 cards', '20 flashcards', 'a few cards', 'a lot of cards'.\n"
                "  Map qualitative words: a few → 6, some → 8, many/a lot → 15.\n"
                "- If BOTH duration and card_count are given, return both.\n"
                "- Return ONLY the JSON object. No explanation, no markdown."
            ),
            f"USER MESSAGE: {user_message}",
            max_tokens=200,
        ).strip()

        # --- Multi-stage intent JSON parser ---
        def _parse_intent(raw: str) -> dict:
            # Stage 1: strip markdown fences
            raw = re.sub(r"^```(?:json)?\s*", "", raw, flags=re.IGNORECASE).strip()
            raw = re.sub(r"\s*```$", "", raw).strip()
            # Stage 2: extract first {...} block
            m = re.search(r"\{[\s\S]*\}", raw)
            if m:
                raw = m.group(0)
            # Stage 3: try direct JSON parse
            try:
                return json.loads(raw)
            except Exception:
                pass
            # Stage 4: regex key extraction as final fallback
            result = {"topic": None, "duration_minutes": None, "card_count": None}
            for key in result:
                pat = rf'"{key}"\s*:\s*("([^"]*?)"|(\d+)|null)'
                km = re.search(pat, raw)
                if km:
                    val = km.group(2) or km.group(3)
                    if val and val.lower() != "null":
                        result[key] = int(val) if key != "topic" else val
            return result

        intent = _parse_intent(intent_raw)

        topic = (intent.get("topic") or "").strip()

        if topic and topic.upper() != "NONE":
            # --- Resolve duration ---
            # If card_count given, convert: 2 min per card (naturally maps to depth tiers)
            MINS_PER_CARD = 2
            raw_duration = intent.get("duration_minutes")
            raw_cards    = intent.get("card_count")

            if raw_duration and raw_cards:
                # Both given – take the max so the longer constraint wins
                resolved_duration = max(int(raw_duration), int(raw_cards) * MINS_PER_CARD)
            elif raw_duration:
                resolved_duration = max(5, int(raw_duration))
            elif raw_cards:
                resolved_duration = max(5, int(raw_cards) * MINS_PER_CARD)
            else:
                resolved_duration = 15   # default: MEDIUM tier

            # Map resolved_duration to expected slide range label for the reply
            if resolved_duration <= 10:
                tier_label = "quick deck (~4–6 slides)"
            elif resolved_duration <= 20:
                tier_label = "standard deck (~7–10 slides)"
            elif resolved_duration <= 35:
                tier_label = "in-depth deck (~11–16 slides)"
            else:
                tier_label = "comprehensive deck (~17–25 slides)"

            teacher_input = {
                "subject": req.subject,
                "grade_level": req.grade_level,
                "topic": topic,
                "selected_materials": [],
                "duration": resolved_duration,
                "similarity_threshold": RAG_SIMILARITY_THRESHOLD,
                "web_search_fn": search_web_ddg,
            }
            try:
                flashcards_data = curriculum_engine.generate_flashcards(teacher_input)
                if flashcards_data:
                    filepath = FLASHCARDS_DIR / f"{flashcards_data['id']}.json"
                    with open(filepath, "w", encoding="utf-8") as f:
                        json.dump(flashcards_data, f, indent=2)

                    reply_msg = (
                        f"I have generated a **{tier_label}** on **{topic}** "
                        f"({resolved_duration}-minute session). Click the button below to view it."
                    )
                    return {
                        "reply": reply_msg,
                        "sources": [],
                        "web_sources": [],
                        "generated_flashcards_id": flashcards_data["id"],
                        "generated_flashcards_filename": f"{flashcards_data['id']}.json",
                        "flashcard_sources": flashcards_data.get("sources", []),
                        "flashcard_web_sources": flashcards_data.get("web_sources", []),
                        "flashcard_used_web_knowledge": flashcards_data.get("used_web_knowledge", False),
                    }
            except Exception as e:
                print(f"RAG Flashcards generation failed: {e}")
                return {
                    "reply": f"I tried to generate flashcards on '{topic}', but an error occurred: {e}",
                    "sources": [],
                    "web_sources": [],
                }

    history_text = "\n".join(
        f"{'Teacher' if message.role == 'user' else 'Assistant'}: {message.text}"
        for message in (req.history or [])[-6:]
    )
    
    try:
        # 1. Search with exact user message (crucial for topic switches like "basic algebra")
        query_vector_exact = rag_embedder.generate_vector(user_message)
        retrieved_exact = rag_vector_db.find_nearest(query_vector_exact, max_results=5)
        
        # 2. Search with history context (crucial for follow-ups like "tell me more")
        retrieved_contextual = []
        if history_text:
            query_vector_context = rag_embedder.generate_vector(f"{history_text}\nTeacher: {user_message}")
            retrieved_contextual = rag_vector_db.find_nearest(query_vector_context, max_results=5)
            
        # Combine and deduplicate
        seen_texts = set()
        combined_chunks = []
        for chunk in retrieved_exact + retrieved_contextual:
            text = chunk.get("text", "")
            if text and text not in seen_texts:
                seen_texts.add(text)
                combined_chunks.append(chunk)
                
        # Sort descending by score
        combined_chunks.sort(key=lambda x: x.get("score", 0), reverse=True)
        retrieved_chunks = combined_chunks
    except Exception as exc:
        print(f"[Chat] RAG lookup failed: {exc}")
        retrieved_chunks = []

    relevant_chunks = [
        chunk for chunk in retrieved_chunks
        if chunk.get("score", 0) >= RAG_SIMILARITY_THRESHOLD
    ][:8]

    if relevant_chunks:
        context = "\n---\n".join(chunk["text"] for chunk in relevant_chunks)
        source_by_name = {}
        for chunk in relevant_chunks:
            metadata = chunk.get("metadata", {})
            source_name = metadata.get("source", "Unknown Material")
            source_by_name[source_name] = {
                "title": source_name,
                "filename": metadata.get("filename", source_name),
                "download_url": f"/api/library/download/{metadata.get('filename', source_name)}",
            }

        source_names = list(source_by_name)
        generated_reply = rag_llm.generate_response(
            "You are Lakad Assistant, an expert AI teaching companion for Filipino DepEd teachers. "
            "Synthesize the provided learning materials into a highly impactful, structured, and pedagogical response. "
            "Use formatting (bolding, bullet points) to make it easy to read. "
            "IMPORTANT: If the provided materials do not contain enough information to meaningfully answer the question, you MUST reply with EXACTLY this phrase and nothing else: INSUFFICIENT_CONTEXT",
            f"LEARNING MATERIALS CONTEXT:\n{context}\n\n"
            f"CONVERSATION HISTORY:\n{history_text or '(none)'}\n\n"
            f"TEACHER QUESTION:\n{user_message}",
        )
        
        if "INSUFFICIENT_CONTEXT" not in generated_reply:
            reply = f"**Library materials used:** {', '.join(source_names)}\n\n{generated_reply}"
            return {"reply": reply, "sources": list(source_by_name.values()), "web_sources": []}

    web_results = search_web_ddg(user_message)
    if not web_results:
        return {
            "reply": (
                "This question is not covered by your library, and I could not retrieve reliable web "
                "references right now. Please try again or upload a related learning material."
            ),
            "sources": [],
            "web_sources": [],
        }

    web_context = "\n---\n".join(
        f"Source {i+1}:\nTitle: {result['title']}\nURL: {result['url']}\nContent: {result['snippet']}"
        for i, result in enumerate(web_results)
    )
    generated_reply = rag_llm.generate_response(
        "You are Lakad Assistant, an expert AI teaching companion for Filipino DepEd teachers. "
        "You have retrieved the following web sources to answer the teacher's question. "
        "Synthesize the information from these sources into a comprehensive, structured, and pedagogical response. "
        "Use headers, bullet points, and bold text to make it easy to read. "
        "You MUST directly answer the question using the content from the sources. "
        "Do NOT tell the user to go search somewhere else. "
        "At the end, naturally mention which sources you used.",
        f"WEB SOURCES:\n{web_context}\n\nCONVERSATION HISTORY:\n{history_text or '(none)'}\n\nTEACHER QUESTION:\n{user_message}",
    )
    return {
        "reply": generated_reply,
        "sources": [],
        "web_sources": [{"title": result["title"], "url": result["url"]} for result in web_results],
    }


# ===========================================================================
# Library endpoints (Learning Material Ingestion)
# ===========================================================================

def extract_text_from_pdf(content: bytes) -> str:
    try:
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(content))
        text = []
        for page in reader.pages:
            page_text = page.extract_text()
            if page_text:
                text.append(page_text)
        return "\n".join(text)
    except Exception as e:
        print(f"PDF extraction error: {e}")
        return ""

def extract_text_from_docx(content: bytes) -> str:
    try:
        import zipfile
        import xml.etree.ElementTree as ET
        with zipfile.ZipFile(io.BytesIO(content)) as z:
            xml_content = z.read("word/document.xml")
        tree = ET.XML(xml_content)
        namespace = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
        paragraphs = []
        for paragraph in tree.findall(".//w:p", namespace):
            texts = [node.text for node in paragraph.findall(".//w:t", namespace) if node.text]
            if texts:
                paragraphs.append("".join(texts))
        return "\n".join(paragraphs)
    except Exception as e:
        print(f"DOCX extraction error: {e}")
        return ""

@app.post("/api/library/upload")
async def upload_learning_material(
    title: str = Form(...),
    file: UploadFile = File(...)
):
    try:
        content = await file.read()
        raw_filename = file.filename or f"{title}.txt"
        lower_filename = raw_filename.lower()
        
        # Save raw file to storage so it can be downloaded later
        saved_filepath = MATERIALS_DIR / raw_filename
        with open(saved_filepath, "wb") as f:
            f.write(content)

        text_content = ""
        if lower_filename.endswith(".pdf"):
            text_content = extract_text_from_pdf(content)
        elif lower_filename.endswith(".docx"):
            text_content = extract_text_from_docx(content)
        else:
            try:
                text_content = content.decode("utf-8")
            except UnicodeDecodeError:
                text_content = content.decode("latin-1")
                
        if not text_content.strip():
            raise HTTPException(status_code=400, detail="Could not extract text from the uploaded file or file is empty.")

        result = curriculum_engine.ingest_learning_material(title, text_content, filename=raw_filename)
        result["download_url"] = f"/api/library/download/{raw_filename}"
        return {"message": "Learning material ingested successfully.", "result": result}
    except HTTPException:
        raise
    except Exception as e:
        print(f"Ingestion failed: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to ingest material: {str(e)}")

@app.get("/api/library/materials")
def list_ingested_materials():
    try:
        docs = rag_vector_db.list_documents()
        for doc in docs:
            fn = doc.get("filename") or doc.get("source")
            doc["download_url"] = f"/api/library/download/{fn}"
        return {"materials": docs}
    except Exception as e:
        print(f"Failed to list materials: {e}")
        return {"materials": []}

@app.delete("/api/library/materials/{filename}")
def delete_learning_material(filename: str):
    material_identifier = Path(filename).name
    if material_identifier != filename:
        raise HTTPException(status_code=400, detail="Invalid material filename.")

    file_path = MATERIALS_DIR / material_identifier
    if not file_path.exists():
        matches = [
            candidate
            for candidate in MATERIALS_DIR.iterdir()
            if candidate.name.casefold() == material_identifier.casefold()
        ]
        if matches:
            file_path = matches[0]

    deleted_chunks = rag_vector_db.delete_documents_by_material(material_identifier)
    if not file_path.exists() and not deleted_chunks:
        raise HTTPException(status_code=404, detail="Learning material not found.")

    if file_path.exists():
        file_path.unlink()
    return {
        "message": "Learning material deleted.",
        "filename": material_identifier,
        "deleted_chunks": deleted_chunks,
    }

@app.get("/api/library/download/{filename}")
def download_learning_material(filename: str):
    file_path = MATERIALS_DIR / filename
    if not file_path.exists():
        # Case-insensitive or partial match fallback
        matches = [f for f in MATERIALS_DIR.iterdir() if f.name.lower() == filename.lower()]
        if matches:
            file_path = matches[0]
        else:
            raise HTTPException(status_code=404, detail="Requested learning material file not found on server.")
    
    return FileResponse(
        path=file_path,
        filename=file_path.name,
        media_type="application/octet-stream"
    )
# ===========================================================================
# Flashcards endpoints (RAG-extended with dependency injection)
# ===========================================================================
@app.post("/api/flashcards/generate")
async def generate_flashcards(req: FlashcardsRequest):
    topic_str = req.topic or ", ".join(req.selected_materials or [])
    
    teacher_input = {
        "subject": req.subject,
        "grade_level": req.grade_level,
        "topic": topic_str,
        "selected_materials": req.selected_materials or [],
        "duration": req.duration,
        "similarity_threshold": RAG_SIMILARITY_THRESHOLD,
        "web_search_fn": search_web_ddg,
    }

    try:
        # Generate RAG grounded flashcards via StandardizedCurriculumEngine
        flashcards_data = curriculum_engine.generate_flashcards(teacher_input)
    except Exception as e:
        print(f"RAG Flashcards generation failed: {e}")
        raise HTTPException(status_code=500, detail=f"Flashcard generation failed: {str(e)}")

    if not flashcards_data:
        raise HTTPException(status_code=500, detail="Flashcard generation failed. Check backend logs.")

    filepath = FLASHCARDS_DIR / f"{flashcards_data['id']}.json"
    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(flashcards_data, f, indent=2)
    return flashcards_data



@app.get("/api/flashcards")
def list_flashcards():
    cards = []
    for file in FLASHCARDS_DIR.glob("*.json"):
        try:
            data = json.loads(file.read_text(encoding="utf-8"))
            cards.append({
                "filename": file.name,
                "id": data.get("id", file.stem),
                "title": data.get("title", "Untitled"),
                "subject": data.get("subject", "General"),
                "grade": data.get("grade", ""),
                "slides_count": len(data.get("slides", [])),
                "created_at": data.get("created_at", ""),
                "timestamp": file.stat().st_mtime
            })
        except Exception:
            pass
    return sorted(cards, key=lambda x: x["timestamp"], reverse=True)


@app.get("/api/flashcards/{filename}")
def get_flashcards(filename: str):
    path = FLASHCARDS_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="Flashcard deck not found.")
    return json.loads(path.read_text(encoding="utf-8"))


SUPPORTED_DECK_LANGUAGES = {"English", "Tagalog", "Cebuano", "Ilonggo"}
TRANSLATED_DECK_FIELDS = ("id", "title", "subject", "grade", "created_at")


def translate_deck(deck: Dict[str, Any], language: str) -> Dict[str, Any]:
    source_slides = deck.get("slides", [])
    translation_payload = [
        {
            "slide": slide.get("slide"),
            "heading": slide.get("heading", ""),
            "subheading": slide.get("subheading", ""),
            "description": slide.get("description", ""),
            "description_unflip": slide.get("description_unflip", ""),
            "description_flip": slide.get("description_flip", ""),
        }
        for slide in source_slides
    ]
    system_instruction = (
        "You are a precise Philippine education translator. Translate every non-empty string "
        f"into {language}. Keep mathematical expressions, variable names, numbers, units, markdown, "
        "and line breaks unchanged. Use clear, age-appropriate classroom language. Return only valid JSON "
        "in this exact shape: {\"slides\": [{\"slide\": 1, \"heading\": \"...\", \"subheading\": \"...\", "
        "\"description\": \"...\", \"description_unflip\": \"...\", \"description_flip\": \"...\"}]}. "
        "Do not add commentary or markdown fences."
    )
    translation_schema = {
        "type": "object",
        "properties": {
            "slides": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "slide": {"type": "integer"},
                        "heading": {"type": "string"},
                        "subheading": {"type": "string"},
                        "description": {"type": "string"},
                        "description_unflip": {"type": "string"},
                        "description_flip": {"type": "string"},
                    },
                    "required": [
                        "slide",
                        "heading",
                        "subheading",
                        "description",
                        "description_unflip",
                        "description_flip",
                    ],
                    "additionalProperties": False,
                },
            },
        },
        "required": ["slides"],
        "additionalProperties": False,
    }
    response = curriculum_engine.llm.generate_response(
        system_instruction,
        json.dumps({"slides": translation_payload}, ensure_ascii=False),
        response_format={
            "type": "json_schema",
            "json_schema": {
                "name": "translated_flashcard_deck",
                "schema": translation_schema,
            },
        },
        max_tokens=8192,
    )
    if response.startswith("LLM Response Generation Fallback:"):
        raise HTTPException(
            status_code=503,
            detail="AI translation service is unavailable. Check the Together AI API configuration and try again.",
        )

    cleaned_response = re.sub(r"^```(?:json)?\s*|\s*```$", "", response.strip())
    try:
        try:
            translated_data = json.loads(cleaned_response)
        except json.JSONDecodeError:
            json_start = cleaned_response.find("{")
            if json_start < 0:
                raise
            translated_data, _ = json.JSONDecoder().raw_decode(cleaned_response[json_start:])
        translated_slides = translated_data["slides"]
    except (json.JSONDecodeError, KeyError, TypeError) as exc:
        raise HTTPException(status_code=502, detail="Translation service returned an invalid response.") from exc

    if len(translated_slides) != len(source_slides):
        raise HTTPException(status_code=502, detail="Translation service returned an incomplete deck.")

    translated_deck = {
        field: deck[field]
        for field in TRANSLATED_DECK_FIELDS
        if field in deck
    }
    translated_deck["slides"] = []
    for source_slide, translated_slide in zip(source_slides, translated_slides):
        translated_deck["slides"].append({
            **source_slide,
            "heading": translated_slide.get("heading", source_slide.get("heading", "")),
            "subheading": translated_slide.get("subheading", source_slide.get("subheading", "")),
            "description": translated_slide.get("description", source_slide.get("description", "")),
            "description_unflip": translated_slide.get("description_unflip", source_slide.get("description_unflip", "")),
            "description_flip": translated_slide.get("description_flip", source_slide.get("description_flip", "")),
        })
    return translated_deck


@app.post("/api/flashcards/{filename}/translations/{language}")
def get_or_create_flashcard_translation(filename: str, language: str):
    if language not in SUPPORTED_DECK_LANGUAGES:
        raise HTTPException(status_code=400, detail="Unsupported deck language.")

    path = FLASHCARDS_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="Flashcard deck not found.")

    deck = json.loads(path.read_text(encoding="utf-8"))
    if language == "English":
        return {**deck, "language": language, "cached": True}

    translations = deck.setdefault("translations", {})
    if language not in translations:
        translations[language] = translate_deck(deck, language)
        serialized_deck = json.dumps(deck, indent=2, ensure_ascii=False)
        path.write_text(serialized_deck, encoding="utf-8")

    return {**translations[language], "language": language, "cached": language in translations}


@app.delete("/api/flashcards/{filename}")
def delete_flashcards(filename: str):
    safe_filename = Path(filename).name
    if safe_filename != filename:
        raise HTTPException(status_code=400, detail="Invalid deck filename.")

    path = FLASHCARDS_DIR / safe_filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="Flashcard deck not found.")
    path.unlink()
    return {"message": "Flashcard deck deleted.", "filename": safe_filename}
