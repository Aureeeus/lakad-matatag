import os
import json
import uuid
import datetime
from typing import List, Optional, Dict, Any
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Body, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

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
    bow_content: str
    sy_start_date: str
    sy_end_date: str
    section_name: str
    section_schedule: str  # e.g., "Mon, Wed, Fri 1:30 PM - 2:30 PM"
    school_calendar: Optional[str] = "Holidays: Aug 21, Aug 28"

class FlashcardsRequest(BaseModel):
    topic: Optional[str] = None
    selected_materials: Optional[List[str]] = []
    subject: str = "Mathematics"
    grade_level: str = "Grade 3"

# --- MOCK GENERATION HELPERS (Fallback when API key is missing or AI fails) ---

def generate_mock_schedule(req: ScheduleRequest) -> Dict[str, Any]:
    start_dt = datetime.datetime.strptime(req.sy_start_date, "%Y-%m-%d") if "-" in req.sy_start_date else datetime.datetime.now()
    topics = [t.strip() for t in req.bow_content.split("\n") if t.strip()] or [
        "M3NS-Ia-1: Whole numbers up to 10,000",
        "M3NS-Ia-2: Place value and value of a digit",
        "M3NS-Ib-3: Reading and writing numbers in symbols and words",
        "M3NS-Ib-4: Comparing and ordering numbers",
        "M3NS-Ic-5: Rounding numbers to the nearest tens, hundreds, thousands"
    ]
    
    items = []
    item_id = 1
    current_date = start_dt
    
    for topic_item in topics:
        code = topic_item.split(":")[0].strip() if ":" in topic_item else "M3NS-Ia"
        topic_title = topic_item.split(":")[1].strip() if ":" in topic_item else topic_item
        
        # Discussion
        while current_date.weekday() in (5, 6): # Skip weekend
            current_date += datetime.timedelta(days=1)
        items.append({
            "id": f"item-{item_id}",
            "date": current_date.strftime("%Y-%m-%d"),
            "time_start": "01:30 PM",
            "time_end": "02:30 PM",
            "section": req.section_name or "3-Mabait",
            "activity": "discussion",
            "topic": f"Introduction to {topic_title}",
            "code": code,
            "notes": "Teacher explanation, visual examples on board"
        })
        item_id += 1
        current_date += datetime.timedelta(days=1)
        
        # Activity
        while current_date.weekday() in (5, 6):
            current_date += datetime.timedelta(days=1)
        items.append({
            "id": f"item-{item_id}",
            "date": current_date.strftime("%Y-%m-%d"),
            "time_start": "01:30 PM",
            "time_end": "02:30 PM",
            "section": req.section_name or "3-Mabait",
            "activity": "activity",
            "topic": f"Group Guided Practice: {topic_title}",
            "code": code,
            "notes": "Differentiated worksheet practice in pairs"
        })
        item_id += 1
        current_date += datetime.timedelta(days=1)

        # Quiz
        while current_date.weekday() in (5, 6):
            current_date += datetime.timedelta(days=1)
        items.append({
            "id": f"item-{item_id}",
            "date": current_date.strftime("%Y-%m-%d"),
            "time_start": "01:30 PM",
            "time_end": "02:30 PM",
            "section": req.section_name or "3-Mabait",
            "activity": "quiz",
            "topic": f"Formative Check: {topic_title}",
            "code": code,
            "notes": "10-item short quiz and self-assessment"
        })
        item_id += 1
        current_date += datetime.timedelta(days=2) # Gap before next competency

    return {
        "id": f"sched-{uuid.uuid4().hex[:8]}",
        "title": f"{req.section_name} - BOW Schedule ({req.sy_start_date} to {req.sy_end_date})",
        "school_year": {
            "start_date": req.sy_start_date,
            "end_date": req.sy_end_date
        },
        "section": req.section_name,
        "items": items
    }

def generate_mock_flashcards(req: FlashcardsRequest) -> Dict[str, Any]:
    topic_name = req.topic or (", ".join(req.selected_materials) if req.selected_materials else "Fractions & Parts of a Whole")
    subject = req.subject
    grade = req.grade_level

    if "Math" in subject:
        slides = [
            {
                "slide": 1,
                "card_mode": "static",
                "heading": topic_name,
                "subheading": "Core Definition & Formula",
                "description": "A fraction represents equal parts of a whole region or set. The top number is the Numerator (parts counted), and the bottom is the Denominator (total equal parts)."
            },
            {
                "slide": 2,
                "card_mode": "flippable",
                "heading": "Math Challenge 1",
                "subheading": "Visualizing Fractions",
                "description_unflip": "A chocolate bar is divided into 10 equal squares. Carlo ate 4 squares. What fraction of the chocolate bar remains?",
                "description_flip": "Total squares = 10. Eaten = 4. Remaining = 10 - 4 = 6 squares. Fraction remaining = 6/10 (or 3/5)."
            },
            {
                "slide": 3,
                "card_mode": "static",
                "heading": "Types of Fractions",
                "subheading": "Proper, Improper, & Mixed",
                "description": "1) Proper: Numerator < Denominator (e.g. 3/4).\n2) Improper: Numerator ≥ Denominator (e.g. 7/4).\n3) Mixed Number: Whole number + Proper fraction (e.g. 1 ¾)."
            },
            {
                "slide": 4,
                "card_mode": "flippable",
                "heading": "Math Challenge 2",
                "subheading": "Simplifying Fractions",
                "description_unflip": "Simplify the fraction 12/16 to its lowest terms.",
                "description_flip": "Find the greatest common factor (GCF) of 12 and 16, which is 4. Divide both by 4: (12÷4)/(16÷4) = 3/4."
            },
            {
                "slide": 5,
                "card_mode": "static",
                "heading": "Summary & Application",
                "subheading": "Real-world Uses of Fractions",
                "description": "We use fractions every day in measuring cooking ingredients, calculating discounts, telling time (quarter past), and sharing items fairly."
            }
        ]
    elif "English" in subject or "Language" in subject:
        slides = [
            {
                "slide": 1,
                "card_mode": "static",
                "heading": topic_name,
                "subheading": "Reading & Language Foundations",
                "description": "Understanding context clues, vocabulary context, and sentence structure helps build fluent reading comprehension."
            },
            {
                "slide": 2,
                "card_mode": "flippable",
                "heading": "Vocabulary Recall",
                "subheading": "Identify the Synonym",
                "description_unflip": "What is a synonym for the word 'METICULOUS' in the sentence: 'She paid meticulous attention to detail'?",
                "description_flip": "'Meticulous' means showing great attention to detail; careful and precise. Synonyms: Thorough, Careful, Diligent."
            },
            {
                "slide": 3,
                "card_mode": "static",
                "heading": "Reading Strategy",
                "subheading": "Main Idea vs Supporting Details",
                "description": "The Main Idea is the central point of a paragraph or story. Supporting Details provide facts, examples, or evidence that explain the main idea."
            },
            {
                "slide": 4,
                "card_mode": "flippable",
                "heading": "Comprehension Check",
                "subheading": "Making Inferences",
                "description_unflip": "Read: 'The clouds grew dark, lightning flashed, and people opened umbrellas.' What can you infer is happening?",
                "description_flip": "You can infer that a thunderstorm or heavy rain shower is about to start."
            }
        ]
    else:
        slides = [
            {
                "slide": 1,
                "card_mode": "static",
                "heading": topic_name,
                "subheading": "Scientific Observation",
                "description": "Science relies on empirical observation, hypothesis testing, and analyzing natural phenomena systematic step-by-step."
            },
            {
                "slide": 2,
                "card_mode": "flippable",
                "heading": "Science Check",
                "subheading": "Concept Verification",
                "description_unflip": "What is the process by which green plants turn sunlight, water, and carbon dioxide into food and oxygen?",
                "description_flip": "Photosynthesis."
            },
            {
                "slide": 3,
                "card_mode": "static",
                "heading": "Key Principles",
                "subheading": "Scientific Method Steps",
                "description": "1. Ask a question\n2. Do background research\n3. Construct a hypothesis\n4. Conduct experiment\n5. Analyze data & draw conclusion."
            }
        ]

    return {
        "id": f"fc-{uuid.uuid4().hex[:8]}",
        "title": topic_name,
        "subject": subject,
        "grade": grade,
        "created_at": datetime.datetime.now().isoformat(),
        "slides": slides
    }

# --- ENDPOINTS ---

@app.get("/")
def root():
    return {"message": "Teacher Assistant AI API is running", "api_key_configured": bool(GEMINI_API_KEY and GEMINI_API_KEY != "your_gemini_api_key_here")}

@app.post("/api/schedule/generate")
async def generate_schedule(req: ScheduleRequest):
    schedule_data = None
    
    # Try calling Gemini AI Studio if API Key is configured
    if genai_client:
        system_skill = get_skill_prompt("generate_schedule")
        prompt = f"""
{system_skill}

Input Data from Teacher:
- BOW Competencies & Topics: {req.bow_content}
- School Year Start Date: {req.sy_start_date}
- School Year End Date: {req.sy_end_date}
- Section Name: {req.section_name}
- Section Schedule Details: {req.section_schedule}
- School Calendar / Non-class Days: {req.school_calendar}

Generate the complete JSON schedule following the skill instructions. Return ONLY valid JSON.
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
                
            # Clean JSON fences if present
            clean_json = text_content.strip()
            if clean_json.startswith("```json"):
                clean_json = clean_json[7:]
            if clean_json.startswith("```"):
                clean_json = clean_json[3:]
            if clean_json.endswith("```"):
                clean_json = clean_json[:-3]
            schedule_data = json.loads(clean_json.strip())
        except Exception as e:
            print(f"AI Generation failed or fallback used: {e}")
            schedule_data = None

    if not schedule_data:
        schedule_data = generate_mock_schedule(req)

    # Save to generated/schedules folder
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
