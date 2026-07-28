import json
import uuid
import datetime
import io
import re
from typing import List, Dict, Any, Optional
from pathlib import Path

# ---------------------------------------------------------------------------
# Helper: strip AI markdown code fences from JSON responses
# ---------------------------------------------------------------------------
def clean_json_text(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```json"):
        cleaned = cleaned[7:]
    elif cleaned.startswith("```"):
        cleaned = cleaned[3:]
    if cleaned.endswith("```"):
        cleaned = cleaned[:-3]
    return cleaned.strip()


# ---------------------------------------------------------------------------
# STEP 1-A  Budget of Work (BOW) PDF → clean topic list
# Prompt mirrors the "Precision Curriculum Parser" spec.
# ---------------------------------------------------------------------------
BOW_PROMPT = """You are a precision curriculum parser. Your task is to analyze the provided Budget of Work (BOW) document and extract ONLY the required lesson sequence, filtering out extraneous details like competency codes, page numbers, or administrative notes.

OUTPUT REQUIREMENTS:
Return a JSON array of objects representing the ordered list of topics. Do not include markdown formatting outside the JSON block.

JSON Schema:
[
  {
    "term": "Term 1",
    "week": 1,
    "unit": "Unit Name or Number",
    "topic": "Clean topic description"
  }
]

IMPORTANT FILTERING RULES:
- Ignore ALL DepEd headers, logos, division/school names, teacher/principal signatures, page numbers, footers.
- Ignore ALL grading percentages, competency code columns, reference book columns, and administrative notes.
- Extract ONLY rows/entries that describe a lesson or topic to be taught in class.
- Ensure every entry has a term, week number, and topic.
"""


def extract_bow_topics(
    genai_client: Any,
    pdf_bytes: Optional[bytes] = None,
    filename: str = ""
) -> List[Dict[str, Any]]:
    """
    Uses Gemini AI (primary) or a regex-based text filter (fallback) to parse
    the BOW PDF and return a clean ordered list of {term, week, unit, topic}.
    """
    topics: List[Dict[str, Any]] = []

    # ── 1. Extract raw text with PyPDF so we always have a text fallback ──
    pdf_text = ""
    if pdf_bytes:
        try:
            import pypdf
            reader = pypdf.PdfReader(io.BytesIO(pdf_bytes))
            pdf_text = "\n".join(
                p.extract_text() for p in reader.pages if p.extract_text()
            )
        except Exception as e:
            print(f"[BOW] PyPDF text extraction warning: {e}")

    # ── 2. Primary: Gemini multimodal extraction with precision prompt ──
    if genai_client and (pdf_bytes or pdf_text):
        try:
            if genai_client != "legacy":
                from google.genai import types
                parts = []
                if pdf_bytes:
                    parts.append(types.Part.from_bytes(data=pdf_bytes, mime_type="application/pdf"))
                if pdf_text:
                    parts.append(f"Extracted PDF Text:\n{pdf_text}")
                parts.append(BOW_PROMPT)

                response = genai_client.models.generate_content(
                    model="gemini-3.6-flash",
                    contents=parts
                )
            else:
                import google.generativeai as legacy_genai
                model = legacy_genai.GenerativeModel("gemini-1.5-flash")
                parts = []
                if pdf_bytes:
                    parts.append({"mime_type": "application/pdf", "data": pdf_bytes})
                parts.append(f"Extracted PDF Text:\n{pdf_text}\n\n{BOW_PROMPT}")
                response = model.generate_content(parts)

            raw = clean_json_text(response.text)
            parsed = json.loads(raw)

            # Normalise: ensure week is int, required fields exist
            for entry in parsed:
                if "topic" in entry:
                    try:
                        entry["week"] = int(entry.get("week", 1))
                    except (ValueError, TypeError):
                        entry["week"] = 1
                    entry.setdefault("term", "Term 1")
                    entry.setdefault("unit", "")
                    topics.append(entry)

        except Exception as e:
            print(f"[BOW] Gemini extraction failed, using regex fallback: {e}")

    # ── 3. Fallback: regex-based noise filter over raw PDF text ──
    if not topics and pdf_text:
        noise = [
            "republic of the philippines", "department of education", "region",
            "division", "budget of work", "curriculum guide", "page ",
            "prepared by:", "approved by:", "learning competency", "content standard",
            "performance standard", "k to 12", "deped", "subject teacher",
            "master teacher", "school year", "grading period",
        ]
        current_term = "Term 1"
        current_week = 1
        current_unit = ""

        for line in pdf_text.split("\n"):
            s = line.strip()
            if not s or len(s) < 4:
                continue
            lo = s.lower()
            if any(nk in lo for nk in noise):
                continue

            # Detect term / quarter changes
            q_match = re.search(r'(quarter|term|q)\s*(\d)', lo)
            if q_match:
                current_term = f"Term {q_match.group(2)}"

            # Detect week changes
            w_match = re.search(r'week\s*(\d+)', lo)
            if w_match:
                current_week = int(w_match.group(1))

            # Detect unit labels
            u_match = re.match(r'unit\s*(\d+|[:\-]\s*\S+)', lo)
            if u_match:
                current_unit = s
                continue

            # Strip embedded competency codes (e.g. M3NS-Ia-1.1)
            clean_topic = re.sub(r'\b[A-Z][A-Z0-9]*-[A-Za-z0-9]+-[\w.]+\b', '', s).strip(" :-")
            if len(clean_topic) > 5 and not clean_topic.isdigit():
                topics.append({
                    "term": current_term,
                    "week": current_week,
                    "unit": current_unit,
                    "topic": clean_topic,
                })

    return topics


# ---------------------------------------------------------------------------
# STEP 1-B  School Calendar Image/PDF → blacklisted dates
# Prompt mirrors the "School Calendar Visual Parser" spec.
# ---------------------------------------------------------------------------
CALENDAR_PROMPT = """You are a school calendar visual parser. Examine this school calendar image and extract all non-teaching days, holidays, exam weeks, and special school events that would disrupt regular class discussions.

OUTPUT REQUIREMENTS:
Return a JSON array of objects listing every date where regular lessons CANNOT occur.

JSON Schema:
[
  {
    "date": "YYYY-MM-DD",
    "event_name": "Midterm Exams / Foundation Day / Holiday",
    "type": "no_class"
  }
]

Valid values for "type": "no_class", "half_day", "event_only"
If the year is not visible, assume 2026. Include ALL dates that affect normal class sessions.
"""


def extract_calendar_events(
    genai_client: Any,
    file_bytes: Optional[bytes] = None,
    filename: str = "",
    mime_type: str = "image/png"
) -> Dict[str, Dict[str, Any]]:
    """
    Uses Gemini Vision/multimodal to parse the class calendar image or PDF
    and return a mapping of { 'YYYY-MM-DD': event_object }.
    """
    events_map: Dict[str, Dict[str, Any]] = {}

    if not (genai_client and file_bytes):
        return events_map

    # Normalise MIME
    if filename.lower().endswith(".pdf"):
        actual_mime = "application/pdf"
    elif filename.lower().endswith((".jpg", ".jpeg")):
        actual_mime = "image/jpeg"
    else:
        actual_mime = mime_type or "image/png"

    try:
        if genai_client != "legacy":
            from google.genai import types
            response = genai_client.models.generate_content(
                model="gemini-3.6-flash",
                contents=[
                    types.Part.from_bytes(data=file_bytes, mime_type=actual_mime),
                    CALENDAR_PROMPT,
                ]
            )
        else:
            import google.generativeai as legacy_genai
            model = legacy_genai.GenerativeModel("gemini-1.5-flash")
            response = model.generate_content([
                {"mime_type": actual_mime, "data": file_bytes},
                CALENDAR_PROMPT,
            ])

        raw = clean_json_text(response.text)
        parsed = json.loads(raw)
        for ev in parsed:
            if "date" in ev:
                events_map[ev["date"]] = ev

    except Exception as e:
        print(f"[Calendar] Gemini extraction failed: {e}")

    return events_map


# ---------------------------------------------------------------------------
# STEP 2  Custom Deterministic Scheduling Algorithm
# Iterates valid school days, skips blacklisted dates, rotates
# Discussion → Activity → Quiz for each topic.
# ---------------------------------------------------------------------------
PATTERN = ["discussion", "activity", "quiz"]


def generate_schedule_custom_algorithm(
    sy_start_date_str: str,
    sy_end_date_str: str,
    teacher_schedule: Dict[str, Any],
    bow_topics: List[Dict[str, Any]],
    blacklisted_dates: Dict[str, Dict[str, Any]],
    section_name: str = "3-Mabait",
    subject: str = "General"
) -> Dict[str, Any]:
    """
    Custom deterministic scheduler.
    Output schema matches the master developer prompt specification.
    """
    if not bow_topics:
        raise ValueError(
            "No lesson topics were found in the Budget of Work PDF. "
            "Please upload a valid BOW document."
        )

    try:
        start_dt = datetime.date.fromisoformat(sy_start_date_str)
    except ValueError:
        raise ValueError(f"Invalid Start SY Date: '{sy_start_date_str}'. Expected YYYY-MM-DD.")

    try:
        end_dt = datetime.date.fromisoformat(sy_end_date_str)
    except ValueError:
        raise ValueError(f"Invalid End SY Date: '{sy_end_date_str}'. Expected YYYY-MM-DD.")

    if start_dt > end_dt:
        raise ValueError("Start SY Date cannot be after End SY Date.")

    WEEKDAY_KEYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
    norm_sched: Dict[str, Any] = {k.lower(): v for k, v in teacher_schedule.items()}

    events: List[Dict[str, Any]] = []
    evt_counter = 1
    curr = start_dt
    topic_idx = 0
    pattern_idx = 0   # 0=discussion, 1=activity, 2=quiz

    while curr <= end_dt:
        date_str = curr.isoformat()
        day_key = WEEKDAY_KEYS[curr.weekday()]
        day_cfg = norm_sched.get(day_key, {})
        is_active = day_cfg.get("enabled", curr.weekday() < 5)

        # ── Blacklisted / special school event ──
        blk = blacklisted_dates.get(date_str)
        if blk and blk.get("type", "no_class") in ("no_class", "half_day"):
            events.append({
                "id": f"evt_{evt_counter:04d}",
                "date": date_str,
                "time_start": day_cfg.get("time_start", "13:30"),
                "time_end": day_cfg.get("time_end", "14:30"),
                "pattern_type": blk.get("type", "no_class"),
                "topic": f"[{blk.get('type','no_class').replace('_',' ').title()}] {blk.get('event_name', 'School Event')}",
                "term": "N/A",
                "week": 0,
                "unit": "",
                "section": section_name,
                "subject": subject,
                "is_overridden": False,
            })
            evt_counter += 1

        elif is_active and topic_idx < len(bow_topics):
            t = bow_topics[topic_idx]
            pattern_type = PATTERN[pattern_idx]

            events.append({
                "id": f"evt_{evt_counter:04d}",
                "date": date_str,
                "time_start": day_cfg.get("time_start", "13:30"),
                "time_end": day_cfg.get("time_end", "14:30"),
                "pattern_type": pattern_type,
                "topic": t.get("topic", f"Lesson {topic_idx + 1}"),
                "term": t.get("term", "Term 1"),
                "week": t.get("week", 1),
                "unit": t.get("unit", ""),
                "section": section_name,
                "subject": subject,
                "is_overridden": False,
            })
            evt_counter += 1

            # Advance the rotation
            pattern_idx += 1
            if pattern_idx >= len(PATTERN):
                pattern_idx = 0
                topic_idx += 1   # move to next topic after full D→A→Q cycle

        curr += datetime.timedelta(days=1)

    if not events:
        raise ValueError(
            "No class sessions could be scheduled. "
            "Please verify the date range and teacher weekly schedule."
        )

    schedule_id = f"sched_{uuid.uuid4().hex[:10]}"
    return {
        "schedule_id": schedule_id,
        "section": section_name,
        "subject": subject,
        "school_year": {
            "start_date": sy_start_date_str,
            "end_date": sy_end_date_str,
        },
        "teacher_schedule": norm_sched,
        "generated_at": datetime.datetime.utcnow().isoformat() + "Z",
        "total_events": len(events),
        "events": events,
    }
