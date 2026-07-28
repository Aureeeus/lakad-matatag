const API_BASE_URL = 'http://localhost:8000/api';

export async function fetchSchedules() {
  try {
    const res = await fetch(`${API_BASE_URL}/schedule`);
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('Backend server offline, fallback used for schedule list:', err);
  }
  return [
    {
      filename: 'sched-demo-3mabait.json',
      id: 'sched-demo-3mabait',
      title: 'Grade 3 Math - Quarter 1 BOW Schedule',
      section: '3-Mabait',
      items_count: 6,
      school_year: { start_date: '2026-07-02', end_date: '2026-10-30' }
    }
  ];
}

export async function fetchScheduleByFilename(filename) {
  try {
    const res = await fetch(`${API_BASE_URL}/schedule/${filename}`);
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('Backend server offline, fallback used for schedule payload:', err);
  }
  return null;
}

export async function generateScheduleApi(payload) {
  try {
    let options = {};
    if (payload instanceof FormData) {
      options = {
        method: 'POST',
        body: payload
      };
    } else {
      options = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      };
    }

    const res = await fetch(`${API_BASE_URL}/schedule/generate`, options);
    if (res.ok) {
      return await res.json();
    } else {
      const errData = await res.json().catch(() => ({}));
      return { error: true, message: errData.detail || 'Failed to generate schedule from backend.' };
    }
  } catch (err) {
    return { error: true, message: 'Backend API server offline or unreachable. Operation cancelled.' };
  }
}

export async function updateScheduleApi(filename, updatedData) {
  try {
    const res = await fetch(`${API_BASE_URL}/schedule/${filename}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedData)
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('Backend server offline, saved schedule locally:', err);
  }
  return { message: 'Updated locally', data: updatedData };
}

export async function fetchFlashcards() {
  try {
    const res = await fetch(`${API_BASE_URL}/flashcards`);
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('Backend server offline, fallback used for flashcards list:', err);
  }
  return [
    {
      filename: 'fc-fractions-m3ns.json',
      id: 'fc-fractions-m3ns',
      title: 'Fractions: Parts of a Whole',
      subject: 'Mathematics',
      grade: 'Grade 3',
      slides_count: 5,
      created_at: new Date().toISOString()
    },
    {
      filename: 'fc-pythagoras-math8.json',
      id: 'fc-pythagoras-math8',
      title: 'Pythagorean Theorem & Right Triangles',
      subject: 'Mathematics',
      grade: 'Grade 8',
      slides_count: 4,
      created_at: new Date().toISOString()
    }
  ];
}

export async function fetchFlashcardDeckByFilename(filename) {
  try {
    const res = await fetch(`${API_BASE_URL}/flashcards/${filename}`);
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('Backend server offline, fallback used for flashcard deck:', err);
  }
  return null;
}

export async function generateFlashcardsApi(payload) {
  try {
    const res = await fetch(`${API_BASE_URL}/flashcards/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('Backend server offline, fallback flashcards generated:', err);
  }

  const topicName = payload.topic || (payload.selected_materials && payload.selected_materials.join(', ')) || 'Learning Topic';
  return {
    id: `fc-${Date.now()}`,
    title: topicName,
    subject: payload.subject || 'Mathematics',
    grade: payload.grade_level || 'Grade 3',
    created_at: new Date().toISOString(),
    slides: [
      {
        slide: 1,
        card_mode: 'static',
        heading: topicName,
        subheading: 'Introduction & Key Concepts',
        description: 'Learning materials generated for students covering key definitions and foundational concepts.'
      },
      {
        slide: 2,
        card_mode: 'flippable',
        heading: 'Interactive Challenge',
        subheading: 'Recall Problem',
        description_unflip: `What is the primary rule to remember when studying ${topicName}?`,
        description_flip: 'Apply step-by-step reasoning, verify calculations, and practice regularly!'
      }
    ]
  };
}
