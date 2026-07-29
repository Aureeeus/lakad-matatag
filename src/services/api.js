const API_BASE_URL = 'http://localhost:8000/api';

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

export async function translateFlashcardDeckApi(filename, language) {
  try {
    const res = await fetch(`${API_BASE_URL}/flashcards/${encodeURIComponent(filename)}/translations/${encodeURIComponent(language)}`, {
      method: 'POST',
    });
    if (res.ok) return await res.json();
    const err = await res.json().catch(() => ({}));
    return { error: true, message: err.detail || 'Deck translation failed.' };
  } catch (e) {
    return { error: true, message: 'Backend server offline or unreachable.' };
  }
}

export async function deleteFlashcardDeckApi(filename) {
  try {
    const res = await fetch(`${API_BASE_URL}/flashcards/${encodeURIComponent(filename)}`, { method: 'DELETE' });
    if (res.ok) return null;
    const err = await res.json().catch(() => ({}));
    return { error: true, message: err.detail || 'Deck deletion failed.' };
  } catch (e) {
    return { error: true, message: 'Backend server offline or unreachable.' };
  }
}

// ── Library ─────────────────────────────────────────────────────────────────
export async function uploadLearningMaterialApi(file, title) {
  try {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('title', title || file.name);

    const res = await fetch(`${API_BASE_URL}/library/upload`, {
      method: 'POST',
      body: formData, // FormData – browser sets correct content-type
    });
    if (res.ok) return await res.json();
    const err = await res.json().catch(() => ({}));
    return { error: true, message: err.detail || 'Upload failed.' };
  } catch (e) {
    return { error: true, message: 'Backend server offline or unreachable.' };
  }
}

export async function fetchIngestedMaterialsApi() {
  try {
    const res = await fetch(`${API_BASE_URL}/library/materials`);
    if (res.ok) {
      const data = await res.json();
      return data.materials || [];
    }
  } catch (e) {
    console.warn('[API] fetchIngestedMaterialsApi offline:', e);
  }
  return [];
}

export async function deleteLearningMaterialApi(filename) {
  try {
    const res = await fetch(`${API_BASE_URL}/library/materials/${encodeURIComponent(filename)}`, { method: 'DELETE' });
    if (res.ok) return null;
    const err = await res.json().catch(() => ({}));
    return { error: true, message: err.detail || 'Material deletion failed.' };
  } catch (e) {
    return { error: true, message: 'Backend server offline or unreachable.' };
  }
}

export function getMaterialDownloadUrl(filename) {
  return `${API_BASE_URL}/library/download/${encodeURIComponent(filename)}`;
}

// ── Chat ────────────────────────────────────────────────────────────────────
export async function sendChatMessageApi(message, history = [], subject = 'General', gradeLevel = 'Grade 3') {
  try {
    const res = await fetch(`${API_BASE_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        history: history.map((m) => ({ role: m.role === 'teacher' ? 'user' : m.role, text: m.text })),
        subject,
        grade_level: gradeLevel,
      }),
    });
    if (res.ok) return await res.json();
    const err = await res.json().catch(() => ({}));
    return { error: true, reply: err.detail || 'Chat request failed.' };
  } catch (e) {
    return { error: true, reply: 'Backend server offline or unreachable.' };
  }
}

export async function generateChatTitleApi(message) {
  try {
    const res = await fetch(`${API_BASE_URL}/chat/title`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });
    if (res.ok) return await res.json();
    return { title: 'New Conversation' };
  } catch (e) {
    return { title: 'New Conversation' };
  }
}
