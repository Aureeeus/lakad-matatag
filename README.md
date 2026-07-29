# Lakad Matatag - Teacher Assistant AI

This repository contains the full source code for the Lakad Matatag Teacher Assistant application, which provides AI-assisted scheduling, chat, flashcard generation, and local resource RAG (Retrieval-Augmented Generation).

## Directory Structure

The application is structured into a separated backend and frontend:

- **`/backend`**: Contains the core Python API and logic engines.
  - `main.py` & `main_aichatbot.py`: Main FastAPI entry points for handling API requests.
  - `scheduler_engine.py`: Handles lesson extraction from Budget of Work (BOW) PDFs, calendar event parsing, and schedule generation.
  - `rag_engine.py`: Core logic for text splitting, semantic embeddings (Gemini/local fallback), and local vector search.
  - `storage/`: Directory for storing ingested materials, persistent schedules, and generated vectors.
  - `generated/`: Output directory for items like generated flashcards and vector embeddings.
- **`/src`**: Contains the React frontend application built with Vite and TailwindCSS.
  - `components/`: Reusable UI elements, e.g., `Chat.jsx`, `Schedule.jsx`, `Flashcards.jsx`, and `PresentationViewer.jsx`.
  - `services/`: API integration and communication logic (`api.js`).
  - `App.jsx` & `main.jsx`: Main entry point and routing for the web app.
- **Root Files**: Configuration and deployment files (e.g., `package.json`, `vite.config.js`, `.env`).

---

## MVP Code Snippets

Below are the core code snippets that drive the MVP logic for scheduling, the main algorithm pipeline, and the RAG system.

### 1. The Scheduling Algorithm
This snippet from `backend/scheduler_engine.py` demonstrates the custom algorithm used to generate the curriculum schedule by mapping topics over active teaching days while bypassing blacklisted dates.

```python
def generate_schedule_custom_algorithm(
    sy_start_date_str: str,
    sy_end_date_str: str,
    teacher_schedule: Dict[str, Any],
    bow_topics: List[Dict[str, Any]],
    blacklisted_dates: Dict[str, Dict[str, Any]],
    section_name: str = "3-Mabait",
    subject: str = "General"
) -> Dict[str, Any]:
    # Parse dates and normalize schedule
    start_dt = datetime.date.fromisoformat(sy_start_date_str)
    end_dt = datetime.date.fromisoformat(sy_end_date_str)
    WEEKDAY_KEYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
    norm_sched = {k.lower(): v for k, v in teacher_schedule.items()}

    events = []
    curr = start_dt
    topic_idx = 0
    evt_counter = 1

    # Traverse date range and map topics to active teaching days
    while curr <= end_dt:
        date_str = curr.isoformat()
        day_key = WEEKDAY_KEYS[curr.weekday()]
        day_cfg = norm_sched.get(day_key, {})
        is_active = day_cfg.get("enabled", curr.weekday() < 5)

        blk = blacklisted_dates.get(date_str)
        if blk and blk.get("type", "no_class") in ("no_class", "half_day"):
            # Handle special school events and holidays
            events.append({
                "id": f"evt_{evt_counter:04d}",
                "date": date_str,
                "pattern_type": blk.get("type"),
                "topic": f"[{blk.get('type').replace('_',' ').title()}] {blk.get('event_name')}",
            })
            evt_counter += 1
        elif is_active and topic_idx < len(bow_topics):
            # Assign topic to standard school day
            t = bow_topics[topic_idx]
            events.append({
                "id": f"evt_{evt_counter:04d}",
                "date": date_str,
                "topic": t.get("topic", f"Lesson {topic_idx + 1}"),
            })
            evt_counter += 1
            topic_idx += 1 # Advance to next topic
            
        curr += datetime.timedelta(days=1)
        
    return {"schedule_id": f"sched_{uuid.uuid4().hex[:10]}", "events": events}
```

### 2. Retrieval-Augmented Generation (RAG) - Fetching Local Resources
This snippet from `backend/rag_engine.py` shows how cosine similarity is used on embedded vectors to fetch the most relevant local resources related to a teacher's query.

```python
def find_nearest(self, query_vector: List[float], max_results: int = 3) -> List[Dict[str, Any]]:
    if not self.documents or not query_vector:
        return []

    scored_docs = []
    for doc in self.documents:
        # Calculate cosine similarity between the query and stored document vectors
        similarity = calc_cosine_similarity(query_vector, doc["vector"])
        scored_docs.append((similarity, doc))

    # Sort documents by similarity score in descending order
    scored_docs.sort(key=lambda x: x[0], reverse=True)
    top_matches = scored_docs[:max_results]
    
    # Return the highest scoring chunk matches
    results = []
    for score, doc in top_matches:
        results.append({
            "score": score,
            "text": doc["text"],
            "metadata": doc["metadata"],
            "id": doc["id"]
        })
    return results
```

### 3. The Algorithm Pipeline (Vector Similarity Calculation)
The underlying algorithm matching for the RAG engine calculates mathematical vector similarities to provide relevant knowledge back to the LLM. 

```python
def calc_cosine_similarity(v1: List[float], v2: List[float]) -> float:
    # Use numpy if available for optimized operations
    if np is not None:
        arr1 = np.array(v1, dtype=np.float32)
        arr2 = np.array(v2, dtype=np.float32)
        norm1 = np.linalg.norm(arr1)
        norm2 = np.linalg.norm(arr2)
        if norm1 == 0 or norm2 == 0:
            return 0.0
        return float(np.dot(arr1, arr2) / (norm1 * norm2))
    else:
        # Fallback to standard Python math
        dot = sum(a * b for a, b in zip(v1, v2))
        norm1 = sum(a * a for a in v1) ** 0.5
        norm2 = sum(b * b for b in v2) ** 0.5
        if norm1 == 0 or norm2 == 0:
            return 0.0
        return dot / (norm1 * norm2)
```
