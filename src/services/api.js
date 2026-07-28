const API_BASE_URL = 'http://localhost:8001/api';

// ── Schedule List ──────────────────────────────────────────────────────────
export async function fetchSchedules() {
  try {
    const res = await fetch(`${API_BASE_URL}/schedule`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('[API] fetchSchedules offline:', e);
  }
  return [];
}

// ── Single Schedule by ID ──────────────────────────────────────────────────
export async function fetchScheduleById(scheduleId) {
  try {
    const res = await fetch(`${API_BASE_URL}/schedule/${scheduleId}`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('[API] fetchScheduleById offline:', e);
  }
  return null;
}

// ── Generate – POST multipart/form-data ───────────────────────────────────
export async function generateScheduleApi(formData) {
  try {
    const res = await fetch(`${API_BASE_URL}/schedule/generate`, {
      method: 'POST',
      body: formData,          // FormData – browser sets correct content-type
    });
    if (res.ok) return await res.json();
    const err = await res.json().catch(() => ({}));
    return { error: true, message: err.detail || 'Generation failed.' };
  } catch (e) {
    return { error: true, message: 'Backend server offline or unreachable. Operation cancelled.' };
  }
}

// ── Update – PUT (after UI edit / drag-and-drop) ──────────────────────────
export async function updateScheduleApi(scheduleId, updatedData) {
  try {
    const res = await fetch(`${API_BASE_URL}/schedule/${scheduleId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedData),
    });
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('[API] updateSchedule offline:', e);
  }
  return { message: 'Updated locally only', data: updatedData };
}

// ── Delete ─────────────────────────────────────────────────────────────────
export async function deleteScheduleApi(scheduleId) {
  try {
    await fetch(`${API_BASE_URL}/schedule/${scheduleId}`, { method: 'DELETE' });
  } catch (e) {
    console.warn('[API] deleteSchedule offline:', e);
  }
}

// ── Flashcards (unchanged) ─────────────────────────────────────────────────
export async function fetchFlashcards() {
  try {
    const res = await fetch(`${API_BASE_URL}/flashcards`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('[API] fetchFlashcards offline:', e);
  }
  return [];
}

export async function fetchFlashcardDeckByFilename(filename) {
  try {
    const res = await fetch(`${API_BASE_URL}/flashcards/${filename}`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('[API] fetchFlashcardDeck offline:', e);
  }
  return null;
}

export async function generateFlashcardsApi(payload) {
  try {
    const res = await fetch(`${API_BASE_URL}/flashcards/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) return await res.json();
    const err = await res.json().catch(() => ({}));
    return { error: true, message: err.detail || 'Flashcard generation failed.' };
  } catch (e) {
    return { error: true, message: 'Backend server offline.' };
  }
}
