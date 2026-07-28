import sys
import os
import json
import uuid
import datetime
from typing import List, Optional, Dict, Any
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Body, File, UploadFile, Form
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
STORAGE_DIR.mkdir(parents=True, exist_ok=True)
FLASHCARDS_DIR.mkdir(parents=True, exist_ok=True)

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


# ===========================================================================
# Flashcards endpoints (unchanged from v1)
# ===========================================================================
@app.post("/api/flashcards/generate")
async def generate_flashcards(req: FlashcardsRequest):
    flashcards_data = None

    if genai_client:
        topic_str = req.topic or ", ".join(req.selected_materials or [])
        prompt = f"""Generate a slide deck (flashcards) in JSON for:
- Topic: {topic_str}
- Subject: {req.subject}
- Grade: {req.grade_level}

Return ONLY valid JSON with schema:
{{
  "id": "fc-xxxx",
  "title": "...",
  "subject": "...",
  "grade": "...",
  "created_at": "...",
  "slides": [
    {{"slide": 1, "card_mode": "static", "heading": "...", "subheading": "...", "description": "..."}},
    {{"slide": 2, "card_mode": "flippable", "heading": "...", "subheading": "...", "description_unflip": "...", "description_flip": "..."}}
  ]
}}"""
        try:
            if genai_client == "legacy":
                import google.generativeai as legacy_genai
                model = legacy_genai.GenerativeModel("gemini-1.5-flash")
                resp = model.generate_content(prompt)
            else:
                resp = genai_client.models.generate_content(model="gemini-2.5-flash", contents=prompt)

            clean = resp.text.strip()
            for fence in ("```json", "```"):
                if clean.startswith(fence):
                    clean = clean[len(fence):]
            if clean.endswith("```"):
                clean = clean[:-3]
            flashcards_data = json.loads(clean.strip())
        except Exception as e:
            print(f"Flashcards AI failed: {e}")

    if not flashcards_data:
        raise HTTPException(status_code=500, detail="Flashcard generation failed. Check API key.")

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
