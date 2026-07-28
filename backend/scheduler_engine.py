import json
import uuid
import datetime
import io
import re
from typing import List, Dict, Any, Optional
from pathlib import Path

# Helper to clean JSON string from AI code fence wrappers
def clean_json_text(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```json"):
        cleaned = cleaned[7:]
    elif cleaned.startswith("```"):
        cleaned = cleaned[3:]
    if cleaned.endswith("```"):
        cleaned = cleaned[:-3]
    return cleaned.strip()

# --- 1. AI INFO EXTRACTION FROM BOW PDF ---
def extract_bow_topics(genai_client: Any, pdf_bytes: Optional[bytes] = None, filename: str = "") -> List[Dict[str, Any]]:
    """
    Uses Gemini AI to analyze the BOW PDF document, filter out all unnecessary metadata/headers/footers,
    and extract ONLY the essential lesson topics with their respective term and week.
    """
    topics = []
    
    # 1. First, extract raw text from PDF using PyPDF if available
    pdf_text = ""
    if pdf_bytes:
        try:
            import pypdf
            reader = pypdf.PdfReader(io.BytesIO(pdf_bytes))
            text_pages = [page.extract_text() for page in reader.pages if page.extract_text()]
            pdf_text = "\n".join(text_pages)
        except Exception as pypdf_err:
            print(f"[SchedulerEngine] PyPDF text extraction warning: {pypdf_err}")

    # Prompt for Gemini AI to filter out all extra info and extract ONLY term, week, topic, code
    ai_prompt = """
You are an expert AI curriculum parser.
Analyze this Budget of Work (BOW) document.

YOUR JOB IS TO FILTER OUT UNNECESSARY INFORMATION:
- Ignore and remove all DepEd headers, logos, DepEd metadata, division/school names, teacher/principal signatures, page numbers, footers, grading percentages, general instructions, and code standards tables.
- Extract ONLY the essential lesson topics that must be scheduled in class across the school year.

For every single lesson, extract:
- "term": The academic quarter or term (e.g. "Quarter 1", "Quarter 2", "Quarter 3", "Quarter 4")
- "week": The scheduled week (e.g. "Week 1", "Week 2")
- "topic": The clean title of the lesson/topic to be discussed in class
- "code": Learning competency code if available (e.g. "M3NS-Ia-1")

Return ONLY a valid JSON array of objects:
[
  {
    "term": "Quarter 1",
    "week": "Week 1",
    "topic": "Visualizes and represents numbers up to 10 000",
    "code": "M3NS-Ia-1"
  }
]
"""

    if genai_client and (pdf_bytes or pdf_text):
        try:
            if genai_client != "legacy":
                from google.genai import types
                content_inputs = []
                if pdf_bytes:
                    content_inputs.append(types.Part.from_bytes(data=pdf_bytes, mime_type="application/pdf"))
                if pdf_text:
                    content_inputs.append(f"Extracted PDF Text:\n{pdf_text}")
                content_inputs.append(ai_prompt)

                response = genai_client.models.generate_content(
                    model="gemini-2.5-flash",
                    contents=content_inputs
                )
                text = clean_json_text(response.text)
                topics = json.loads(text)
            else:
                import google.generativeai as legacy_genai
                model = legacy_genai.GenerativeModel("gemini-1.5-flash")
                content_inputs = []
                if pdf_bytes:
                    content_inputs.append({"mime_type": "application/pdf", "data": pdf_bytes})
                content_inputs.append(f"Extracted PDF Text:\n{pdf_text}\n\n{ai_prompt}")

                response = model.generate_content(content_inputs)
                text = clean_json_text(response.text)
                topics = json.loads(text)
        except Exception as e:
            print(f"[SchedulerEngine] AI BOW extraction failed: {e}")

    # Fallback Text Filtering Engine if AI client is missing or API failed
    if not topics and pdf_text:
        current_term = "Quarter 1"
        current_week = "Week 1"
        
        # Ignored header/footer noise keywords
        noise_keywords = [
            "republic of the philippines", "department of education", "region", "division",
            "budget of work", "curriculum guide", "page ", "prepared by:", "approved by:",
            "learning competency", "domain", "content standard", "performance standard",
            "k to 12", "deped", "subject teacher", "master teacher"
        ]

        lines = pdf_text.split("\n")
        for line in lines:
            line_str = line.strip()
            if not line_str or len(line_str) < 4:
                continue
            
            lower_line = line_str.lower()
            
            # Filter out administrative header/footer noise
            if any(nk in lower_line for nk in noise_keywords):
                continue
                
            # Detect Term / Quarter changes
            if "quarter 1" in lower_line or "1st quarter" in lower_line or "q1" in lower_line:
                current_term = "Quarter 1"
            elif "quarter 2" in lower_line or "2nd quarter" in lower_line or "q2" in lower_line:
                current_term = "Quarter 2"
            elif "quarter 3" in lower_line or "3rd quarter" in lower_line or "q3" in lower_line:
                current_term = "Quarter 3"
            elif "quarter 4" in lower_line or "4th quarter" in lower_line or "q4" in lower_line:
                current_term = "Quarter 4"

            # Detect Week changes
            week_match = re.search(r'week\s*(\d+)', lower_line)
            if week_match:
                current_week = f"Week {week_match.group(1)}"

            # Detect Competency Code & Topic
            code_match = re.search(r'([a-zA-Z0-9]+-[a-zA-Z0-9]+-[a-zA-Z0-9]+)', line_str)
            code = code_match.group(1) if code_match else "BOW"
            
            # Clean topic title
            clean_topic = line_str
            if code_match:
                clean_topic = line_str.replace(code, "").strip(" :-")
                
            if len(clean_topic) > 5 and not clean_topic.isdigit():
                topics.append({
                    "term": current_term,
                    "week": current_week,
                    "code": code,
                    "topic": clean_topic
                })
        
    return topics

# --- 2. AI INFO EXTRACTION FROM CLASS CALENDAR IMAGE/PDF ---
def extract_calendar_events(genai_client: Any, file_bytes: Optional[bytes] = None, filename: str = "", mime_type: str = "image/png") -> Dict[str, Dict[str, Any]]:
    """
    Uses Gemini Multimodal / OCR vision capabilities to extract special dates, holidays,
    and events from a Class Calendar image or PDF. Returns a dict keyed by 'YYYY-MM-DD'.
    No hardcoded default fallbacks are used.
    """
    events_map = {}
    
    if genai_client and file_bytes:
        try:
            prompt = """
You are an AI calendar OCR scanner. Analyze this class calendar document/image.
Identify all official holidays, school activities, examination weeks, and non-class days throughout the academic year.

Return ONLY a valid JSON array of objects formatted as:
[
  {
    "date": "YYYY-MM-DD",
    "title": "Ninoy Aquino Day",
    "type": "holiday",
    "is_no_class": true
  }
]
If exact year is not shown, assume current year 2026.
"""
            if filename.endswith(".pdf"):
                actual_mime = "application/pdf"
            elif filename.endswith(".jpg") or filename.endswith(".jpeg"):
                actual_mime = "image/jpeg"
            else:
                actual_mime = mime_type or "image/png"

            if genai_client != "legacy":
                from google.genai import types
                response = genai_client.models.generate_content(
                    model="gemini-2.5-flash",
                    contents=[
                        types.Part.from_bytes(data=file_bytes, mime_type=actual_mime),
                        prompt
                    ]
                )
                text = clean_json_text(response.text)
                parsed_list = json.loads(text)
            else:
                import google.generativeai as legacy_genai
                model = legacy_genai.GenerativeModel("gemini-1.5-flash")
                response = model.generate_content([
                    {"mime_type": actual_mime, "data": file_bytes},
                    prompt
                ])
                text = clean_json_text(response.text)
                parsed_list = json.loads(text)

            for ev in parsed_list:
                if "date" in ev:
                    events_map[ev["date"]] = ev
        except Exception as e:
            print(f"[SchedulerEngine] AI Calendar extraction failed: {e}")

    return events_map

# --- 3. CUSTOM DETERMINISTIC SCHEDULING ALGORITHM ---
def generate_schedule_custom_algorithm(
    sy_start_date_str: str,
    sy_end_date_str: str,
    teacher_schedule: Dict[str, Any],
    bow_topics: List[Dict[str, Any]],
    calendar_events: Dict[str, Dict[str, Any]],
    section_name: str = "3-Mabait"
) -> Dict[str, Any]:
    """
    Custom deterministic algorithm to mark all dates according to teacher's schedule.
    Each BOW topic begins no earlier than its assigned week and follows the
    discussion -> activity -> quiz pattern. Available teaching dates before the
    next BOW week receive reinforcement discussions for the latest completed topic.
    Raises ValueError if bow_topics is empty.
    """
    if not bow_topics:
        raise ValueError("No learning topics found in the Budget of Work (BOW) file. Please upload a valid BOW PDF document.")

    try:
        start_dt = datetime.datetime.strptime(sy_start_date_str, "%Y-%m-%d").date()
    except Exception:
        raise ValueError(f"Invalid Start SY Date format: {sy_start_date_str}. Expected YYYY-MM-DD.")

    try:
        end_dt = datetime.datetime.strptime(sy_end_date_str, "%Y-%m-%d").date()
    except Exception:
        raise ValueError(f"Invalid End SY Date format: {sy_end_date_str}. Expected YYYY-MM-DD.")

    if start_dt > end_dt:
        raise ValueError("Start SY Date cannot be after End SY Date.")

    weekday_keys = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]

    normalized_t_sched = {}
    for k, v in teacher_schedule.items():
        normalized_t_sched[k.lower()] = v

    items = []
    item_counter = 1
    curr = start_dt
    topic_idx = 0
    pattern_sequence = ["discussion", "activity", "quiz"]
    pattern_idx = 0
    last_completed_topic = None

    def bow_week_number(topic: Dict[str, Any]) -> int:
        match = re.search(r"\d+", str(topic.get("week", "")))
        return int(match.group()) if match else 1

    while curr <= end_dt and topic_idx < len(bow_topics):
        date_str = curr.strftime("%Y-%m-%d")
        formatted_date = curr.strftime("%m/%d/%y")
        day_key = weekday_keys[curr.weekday()]
        
        day_config = normalized_t_sched.get(day_key, {})
        is_active_day = day_config.get("enabled", curr.weekday() < 5)

        # 1. Check if date has a special school calendar event/holiday
        event = calendar_events.get(date_str)
        if event and event.get("is_no_class", True):
            items.append({
                "id": f"item-{item_counter}",
                "date": date_str,
                "date_formatted": formatted_date,
                "time_start": day_config.get("time_start", "01:30 PM"),
                "time_end": day_config.get("time_end", "02:30 PM"),
                "section": section_name,
                "activity": event.get("type", "holiday"),
                "topic": f"[SCHOOL EVENT] {event.get('title', 'Special Activity')}",
                "week": "N/A",
                "term": "N/A",
                "code": "EVENT",
                "notes": f"School calendar event: {event.get('title')} (No regular lesson)"
            })
            item_counter += 1
        elif is_active_day:
            school_week = ((curr - start_dt).days // 7) + 1
            current_topic = bow_topics[topic_idx]
            topic_week = bow_week_number(current_topic)

            # Keep a completed topic active through the gap before the next BOW week.
            if school_week < topic_week:
                if not last_completed_topic:
                    curr += datetime.timedelta(days=1)
                    continue
                current_topic = last_completed_topic
                activity_type = "discussion"
                is_reinforcement = True
            else:
                activity_type = pattern_sequence[pattern_idx]
                is_reinforcement = False
            
            topic_name = current_topic.get("topic", f"Lesson {topic_idx + 1}")
            code = current_topic.get("code", f"BOW-{topic_idx + 1}")
            term = current_topic.get("term", "Q1")
            week = current_topic.get("week", "Week 1")

            notes_map = {
                "discussion": f"Direct instruction, concept explanation for {topic_name}",
                "activity": f"Hands-on student activity, group practice for {topic_name}",
                "quiz": f"Formative check/quiz and evaluation for {topic_name}"
            }
            if is_reinforcement:
                notes_map["discussion"] = f"Reinforcement discussion and guided practice for {topic_name} before the next BOW week"

            items.append({
                "id": f"item-{item_counter}",
                "date": date_str,
                "date_formatted": formatted_date,
                "time_start": day_config.get("time_start", "01:30 PM"),
                "time_end": day_config.get("time_end", "02:30 PM"),
                "section": section_name,
                "activity": activity_type,
                "topic": topic_name,
                "week": week,
                "term": term,
                "code": code,
                "notes": notes_map.get(activity_type, topic_name)
            })
            item_counter += 1

            if not is_reinforcement:
                pattern_idx += 1
                if pattern_idx >= len(pattern_sequence):
                    pattern_idx = 0
                    last_completed_topic = current_topic
                    topic_idx += 1

        curr += datetime.timedelta(days=1)

    if not items:
        raise ValueError("No active teaching sessions could be scheduled with the provided dates and teacher schedule.")

    sched_id = f"sched-{uuid.uuid4().hex[:8]}"
    return {
        "id": sched_id,
        "title": f"{section_name} - Academic BOW Schedule ({sy_start_date_str} to {sy_end_date_str})",
        "school_year": {
            "start_date": sy_start_date_str,
            "end_date": sy_end_date_str
        },
        "section": section_name,
        "teacher_schedule": normalized_t_sched,
        "total_items": len(items),
        "created_at": datetime.datetime.now().isoformat(),
        "items": items
    }
