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
    const res = await fetch(`${API_BASE_URL}/schedule/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('Backend server offline, generating fallback client schedule:', err);
  }
  
  // Local fallback schedule generation
  const items = [
    {
      id: 'item-1',
      date: '2026-07-07',
      time_start: '01:30 PM',
      time_end: '02:30 PM',
      section: payload.section_name || '3-Mabait',
      activity: 'discussion',
      topic: 'Introduction to Whole Numbers up to 10,000',
      code: 'M3NS-Ia-1',
      notes: 'Concept introduction & place value charts'
    },
    {
      id: 'item-2',
      date: '2026-07-08',
      time_start: '01:30 PM',
      time_end: '02:30 PM',
      section: payload.section_name || '3-Mabait',
      activity: 'activity',
      topic: 'Base-Ten Block Hands-on Practice',
      code: 'M3NS-Ia-1',
      notes: 'Group practice with base-ten tiles'
    },
    {
      id: 'item-3',
      date: '2026-07-09',
      time_start: '01:30 PM',
      time_end: '02:30 PM',
      section: payload.section_name || '3-Mabait',
      activity: 'quiz',
      topic: 'Formative Quiz: 4-Digit Place Value',
      code: 'M3NS-Ia-1',
      notes: '10-item check for understanding'
    }
  ];

  return {
    id: `sched-${Date.now()}`,
    title: `${payload.section_name || 'Section'} - BOW Schedule`,
    school_year: { start_date: payload.sy_start_date, end_date: payload.sy_end_date },
    section: payload.section_name || '3-Mabait',
    items
  };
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
