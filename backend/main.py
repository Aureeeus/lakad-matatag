import sys
import os
import json
import uuid
import datetime
import io
import re
import requests
from typing import List, Optional, Dict, Any
from pathlib import Path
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
        "duration": req.duration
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
            })
        except Exception:
            pass
    return sorted(cards, key=lambda x: x["created_at"], reverse=True)


@app.get("/api/flashcards/{filename}")
def get_flashcards(filename: str):
    path = FLASHCARDS_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="Flashcard deck not found.")
    return json.loads(path.read_text(encoding="utf-8"))


# ===========================================================================
# Web Search Utility (DuckDuckGo HTML fallback)
# ===========================================================================
from urllib.parse import unquote

def search_web_ddg(query: str, max_results: int = 5) -> List[Dict[str, Any]]:
    """Scrape DuckDuckGo HTML endpoint for search results."""
    url = "https://html.duckduckgo.com/html/"
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/110.0.0.0 Safari/537.36"
        )
    }
    try:
        resp = requests.get(url, headers=headers, params={"q": query}, timeout=10)
        resp.raise_for_status()
        html = resp.text

        a_matches = re.findall(
            r'<a[^>]*class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)</a>', html
        )
        snippet_matches = re.findall(
            r'<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)</a>', html
        )

        results: List[Dict[str, Any]] = []
        for i in range(min(len(a_matches), len(snippet_matches), max_results)):
            link, title_raw = a_matches[i]
            snippet_raw = snippet_matches[i]

            title = re.sub(r"<[^>]+>", "", title_raw).strip()
            snippet = re.sub(r"<[^>]+>", "", snippet_raw).strip()

            if "uddg=" in link:
                link = unquote(link.split("uddg=")[1].split("&")[0])
            elif link.startswith("//"):
                link = "https:" + link

            results.append({"title": title, "url": link, "snippet": snippet})
        return results
    except Exception as exc:
        print(f"[Chat] Web search error: {exc}")
        return []


# ===========================================================================
# POST /api/chat  – AI Chatbot with RAG + Web Search Fallback
# ===========================================================================
_FLASHCARD_KEYWORDS = [
    "generate flashcard", "create flashcard", "make flashcard",
    "generate a flashcard", "create a flashcard", "make a flashcard",
    "generate flash card", "create flash card", "make flash card",
    "generate learning material", "create learning material",
    "make learning material", "generate a learning material",
]

RAG_SIMILARITY_THRESHOLD = 0.58


@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest):
    user_msg = req.message.strip()
    if not user_msg:
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    lower_msg = user_msg.lower()

    # ── 1. Intent: Generate Flashcards ──────────────────────────────────────
    if any(kw in lower_msg for kw in _FLASHCARD_KEYWORDS):
        # Strip the keyword prefix to extract the topic
        topic = user_msg
        for kw in _FLASHCARD_KEYWORDS:
            if kw in lower_msg:
                idx = lower_msg.index(kw) + len(kw)
                remainder = user_msg[idx:].strip().lstrip(":").lstrip("about").lstrip("on").lstrip("for").strip()
                if remainder:
                    topic = remainder
                break

        teacher_input = {
            "subject": req.subject,
            "grade_level": req.grade_level,
            "topic": topic,
            "selected_materials": [],
            "duration": 15,
        }

        try:
            flashcards_data = curriculum_engine.generate_flashcards(teacher_input)
            filepath = FLASHCARDS_DIR / f"{flashcards_data['id']}.json"
            with open(filepath, "w", encoding="utf-8") as f:
                json.dump(flashcards_data, f, indent=2)

            return {
                "reply": (
                    f"I've generated a flashcard deck: **{flashcards_data.get('title', topic)}** "
                    f"with {len(flashcards_data.get('slides', []))} slides. "
                    f"Click the button below to open it!"
                ),
                "sources": [],
                "web_sources": [],
                "generated_flashcards_id": flashcards_data["id"],
                "generated_flashcards_filename": filepath.name,
            }
        except Exception as exc:
            print(f"[Chat] Flashcard generation failed: {exc}")
            return {
                "reply": f"I tried to generate flashcards but encountered an error: {exc}",
                "sources": [],
                "web_sources": [],
            }

    # ── 2. RAG Lookup (local references) ───────────────────────────────────
    query_vector = rag_embedder.generate_vector(user_msg)
    retrieved = rag_vector_db.find_nearest(query_vector, max_results=5)

    # Filter to chunks above the similarity threshold
    relevant = [r for r in retrieved if r.get("score", 0) >= RAG_SIMILARITY_THRESHOLD]

    # ── 3a. Grounded on local materials ────────────────────────────────────
    if relevant:
        context_text = "\n---\n".join([r["text"] for r in relevant])
        source_names = list({r["metadata"].get("source", "Unknown") for r in relevant})

        # Build conversation history for context
        history_text = ""
        if req.history:
            for h in req.history[-6:]:
                role_label = "Teacher" if h.role == "user" else "Assistant"
                history_text += f"{role_label}: {h.text}\n"

        system_instruction = (
            "You are Lakad Assistant, an AI teaching assistant for Filipino DepEd teachers.\n"
            "You answer questions grounded STRICTLY on the provided LEARNING MATERIALS CONTEXT below.\n"
            "If the context does not contain enough info, say so honestly and offer to search the web.\n"
            "Be warm, helpful, and concise. Use examples appropriate for the teacher's grade level.\n"
            "Format your response with clear structure using markdown where helpful."
        )

        user_prompt = (
            f"LEARNING MATERIALS CONTEXT:\n{context_text}\n\n"
            f"CONVERSATION HISTORY:\n{history_text}\n"
            f"TEACHER'S QUESTION:\n{user_msg}"
        )

        reply = rag_llm.generate_response(system_instruction, user_prompt)

        return {
            "reply": reply,
            "sources": source_names,
            "web_sources": [],
        }

    # ── 3b. Web search fallback ────────────────────────────────────────────
    web_results = search_web_ddg(user_msg, max_results=5)

    if web_results:
        web_context = "\n---\n".join(
            [f"Title: {r['title']}\nURL: {r['url']}\nSnippet: {r['snippet']}" for r in web_results]
        )
        web_source_list = [{"title": r["title"], "url": r["url"]} for r in web_results]

        history_text = ""
        if req.history:
            for h in req.history[-6:]:
                role_label = "Teacher" if h.role == "user" else "Assistant"
                history_text += f"{role_label}: {h.text}\n"

        system_instruction = (
            "You are Lakad Assistant, an AI teaching assistant for Filipino DepEd teachers.\n"
            "No local learning materials matched this question, so you searched the web.\n"
            "Answer the teacher's question based on the WEB SEARCH RESULTS below.\n"
            "IMPORTANT: Cite which sources you used by mentioning their titles.\n"
            "Be warm, helpful, accurate, and concise.\n"
            "Format your response with clear structure using markdown where helpful."
        )

        user_prompt = (
            f"WEB SEARCH RESULTS:\n{web_context}\n\n"
            f"CONVERSATION HISTORY:\n{history_text}\n"
            f"TEACHER'S QUESTION:\n{user_msg}"
        )

        reply = rag_llm.generate_response(system_instruction, user_prompt)

        return {
            "reply": reply,
            "sources": [],
            "web_sources": web_source_list,
        }

    # ── 3c. General conversation fallback ──────────────────────────────────
    history_text = ""
    if req.history:
        for h in req.history[-6:]:
            role_label = "Teacher" if h.role == "user" else "Assistant"
            history_text += f"{role_label}: {h.text}\n"

    system_instruction = (
        "You are Lakad Assistant, a warm and helpful AI teaching assistant for Filipino DepEd teachers.\n"
        "Have a natural, friendly conversation. You can help with teaching tips, lesson ideas, "
        "classroom management, and general education questions.\n"
        "If the teacher asks about a specific topic that would benefit from reference materials, "
        "suggest they upload materials to the Library for grounded answers, or let them know "
        "you can generate flashcards if they ask.\n"
        "Be concise and encouraging."
    )

    user_prompt = f"CONVERSATION HISTORY:\n{history_text}\nTEACHER:\n{user_msg}"

    reply = rag_llm.generate_response(system_instruction, user_prompt)

    return {
        "reply": reply,
        "sources": [],
        "web_sources": [],
    }
