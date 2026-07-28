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

# Directory setup
BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from scheduler_engine import extract_bow_topics, extract_calendar_events, generate_schedule_custom_algorithm

# Load environment variables
load_dotenv()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")

# Directory setup
BASE_DIR = Path(__file__).resolve().parent
SKILLS_DIR = BASE_DIR / "skills"
SCHEDULES_DIR = BASE_DIR / "generated" / "schedules"
FLASHCARDS_DIR = BASE_DIR / "generated" / "flashcards"

SCHEDULES_DIR.mkdir(parents=True, exist_ok=True)
FLASHCARDS_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="Teacher Assistant AI API", version="1.0.0")

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Helper function to read skill prompt
def get_skill_prompt(skill_name: str) -> str:
    skill_file = SKILLS_DIR / f"{skill_name}.md"
    if skill_file.exists():
        return skill_file.read_text(encoding="utf-8")
    return ""

# Try importing google-genai or google-generativeai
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

# Input schemas
class ScheduleRequest(BaseModel):
    bow_content: Optional[str] = None
    sy_start_date: str = "2026-07-02"
    sy_end_date: str = "2026-10-30"
    section_name: str = "3-Mabait"
    teacher_schedule: Optional[Dict[str, Any]] = None
    school_calendar: Optional[str] = None

class FlashcardsRequest(BaseModel):
    topic: Optional[str] = None
    selected_materials: Optional[List[str]] = []
    subject: str = "Mathematics"
    grade_level: str = "Grade 3"

# --- ENDPOINTS ---

@app.get("/")
def root():
    return {"message": "Teacher Assistant AI API is running", "api_key_configured": bool(GEMINI_API_KEY and GEMINI_API_KEY != "your_gemini_api_key_here")}

@app.post("/api/schedule/generate")
async def generate_schedule(
    sy_start_date: str = Form("2026-07-02"),
    sy_end_date: str = Form("2026-10-30"),
    section_name: str = Form("3-Mabait"),
    teacher_schedule: Optional[str] = Form(None),
    bow_content: Optional[str] = Form(None),
    bow_file: Optional[UploadFile] = File(None),
    calendar_file: Optional[UploadFile] = File(None)
):
    pdf_bytes = None
    pdf_filename = ""
    if bow_file:
        pdf_bytes = await bow_file.read()
        pdf_filename = bow_file.filename

    bow_topics = extract_bow_topics(genai_client, pdf_bytes, pdf_filename)
    
    if bow_content and not pdf_bytes:
        custom_topics = []
        for line in bow_content.split("\n"):
            line = line.strip()
            if line:
                parts = line.split(":", 1)
                code = parts[0].strip() if len(parts) > 1 else "BOW"
                topic = parts[1].strip() if len(parts) > 1 else line
                custom_topics.append({"term": "Quarter 1", "week": "Week 1", "code": code, "topic": topic})
        if custom_topics:
            bow_topics = custom_topics

    if not bow_topics:
        raise HTTPException(
            status_code=400,
            detail="Failed to extract topics from BOW PDF file. Please ensure a valid Budget of Work PDF document is uploaded."
        )

    cal_bytes = None
    cal_filename = ""
    cal_mime = "image/png"
    if calendar_file:
        cal_bytes = await calendar_file.read()
        cal_filename = calendar_file.filename
        cal_mime = calendar_file.content_type or "image/png"

    calendar_events = extract_calendar_events(genai_client, cal_bytes, cal_filename, cal_mime)

    t_sched_dict = {}
    if teacher_schedule:
        try:
            t_sched_dict = json.loads(teacher_schedule)
        except Exception:
            pass

    if not t_sched_dict:
        t_sched_dict = {
            "monday": {"enabled": True, "time_start": "01:30 PM", "time_end": "02:30 PM"},
            "tuesday": {"enabled": True, "time_start": "01:30 PM", "time_end": "02:30 PM"},
            "wednesday": {"enabled": True, "time_start": "01:30 PM", "time_end": "02:30 PM"},
            "thursday": {"enabled": True, "time_start": "01:30 PM", "time_end": "02:30 PM"},
            "friday": {"enabled": True, "time_start": "01:30 PM", "time_end": "02:30 PM"},
            "saturday": {"enabled": False, "time_start": "08:00 AM", "time_end": "09:00 AM"},
            "sunday": {"enabled": False, "time_start": "08:00 AM", "time_end": "09:00 AM"}
        }

    try:
        schedule_data = generate_schedule_custom_algorithm(
            sy_start_date_str=sy_start_date,
            sy_end_date_str=sy_end_date,
            teacher_schedule=t_sched_dict,
            bow_topics=bow_topics,
            calendar_events=calendar_events,
            section_name=section_name
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Schedule generation error: {str(exc)}")

    filename = f"{schedule_data['id']}.json"
    filepath = SCHEDULES_DIR / filename
    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(schedule_data, f, indent=2)

    return schedule_data


@app.get("/api/schedule")
def list_schedules():
    files = list(SCHEDULES_DIR.glob("*.json"))
    schedules = []
    for file in files:
        try:
            with open(file, "r", encoding="utf-8") as f:
                data = json.load(f)
                schedules.append({
                    "filename": file.name,
                    "id": data.get("id", file.stem),
                    "title": data.get("title", "Untitled Schedule"),
                    "section": data.get("section", "N/A"),
                    "items_count": len(data.get("items", [])),
                    "school_year": data.get("school_year", {})
                })
        except Exception:
            pass
    return sorted(schedules, key=lambda x: x["filename"], reverse=True)

@app.get("/api/schedule/{filename}")
def get_schedule(filename: str):
    filepath = SCHEDULES_DIR / filename
    if not filepath.exists():
        raise HTTPException(status_code=404, detail="Schedule not found")
    with open(filepath, "r", encoding="utf-8") as f:
        return json.load(f)

@app.put("/api/schedule/{filename}")
def update_schedule(filename: str, updated_data: Dict[str, Any] = Body(...)):
    filepath = SCHEDULES_DIR / filename
    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(updated_data, f, indent=2)
    return {"message": "Schedule updated successfully", "data": updated_data}

@app.post("/api/flashcards/generate")
async def generate_flashcards(req: FlashcardsRequest):
    flashcards_data = None
    
    if genai_client:
        system_skill = get_skill_prompt("generate_flashcards")
        topic_str = req.topic or ", ".join(req.selected_materials or [])
        prompt = f"""
{system_skill}

Input Data from Teacher:
- Topic / Materials: {topic_str}
- Subject: {req.subject}
- Grade Level: {req.grade_level}

Generate a slide deck (flashcards) in JSON following the skill guidelines.
Ensure static cards present clear content and flippable cards present problem/solution or question/answer.
Return ONLY valid JSON.
"""
        try:
            if genai_client == "legacy":
                import google.generativeai as legacy_genai
                model = legacy_genai.GenerativeModel("gemini-1.5-flash")
                response = model.generate_content(prompt)
                text_content = response.text
            else:
                response = genai_client.models.generate_content(
                    model="gemini-2.5-flash",
                    contents=prompt,
                )
                text_content = response.text

            clean_json = text_content.strip()
            if clean_json.startswith("```json"):
                clean_json = clean_json[7:]
            if clean_json.startswith("```"):
                clean_json = clean_json[3:]
            if clean_json.endswith("```"):
                clean_json = clean_json[:-3]
            flashcards_data = json.loads(clean_json.strip())
        except Exception as e:
            print(f"Flashcards AI Generation failed or fallback used: {e}")
            flashcards_data = None

    if not flashcards_data:
        flashcards_data = generate_mock_flashcards(req)

    # Save to generated/flashcards folder
    filename = f"{flashcards_data['id']}.json"
    filepath = FLASHCARDS_DIR / filename
    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(flashcards_data, f, indent=2)

    return flashcards_data

@app.get("/api/flashcards")
def list_flashcards():
    files = list(FLASHCARDS_DIR.glob("*.json"))
    cards = []
    for file in files:
        try:
            with open(file, "r", encoding="utf-8") as f:
                data = json.load(f)
                cards.append({
                    "filename": file.name,
                    "id": data.get("id", file.stem),
                    "title": data.get("title", "Untitled Flashcard Deck"),
                    "subject": data.get("subject", "General"),
                    "grade": data.get("grade", "Grade 3"),
                    "slides_count": len(data.get("slides", [])),
                    "created_at": data.get("created_at", "")
                })
        except Exception:
            pass
    return sorted(cards, key=lambda x: x["created_at"], reverse=True)

@app.get("/api/flashcards/{filename}")
def get_flashcards(filename: str):
    filepath = FLASHCARDS_DIR / filename
    if not filepath.exists():
        raise HTTPException(status_code=404, detail="Flashcards deck not found")
    with open(filepath, "r", encoding="utf-8") as f:
        return json.load(f)
