import React, { useState, useEffect, useCallback } from 'react';
import {
  CalendarDays, FileUp, Sparkles, Plus, Edit2, Save, Trash2,
  X, Clock, RefreshCw, ChevronLeft, ChevronRight, FileText,
  Image as ImageIcon, BookOpen, AlertTriangle, CheckCircle2, Info
} from 'lucide-react';
import {
  fetchSchedules, fetchScheduleById,
  generateScheduleApi, updateScheduleApi, deleteScheduleApi
} from '../services/api';
import ConfirmDialog from './ConfirmDialog';

// ── Colour tokens per pattern type (Soft, friendly visual design) ──────────────
const PATTERN_STYLES = {
  discussion: {
    bg: 'bg-teal-600',
    border: 'border-teal-700',
    text: 'text-white',
    badge: 'bg-teal-50 text-teal-900 border-teal-200 font-bold',
    label: 'Discussion / Lesson'
  },
  activity: {
    bg: 'bg-amber-600',
    border: 'border-amber-700',
    text: 'text-white',
    badge: 'bg-amber-50 text-amber-900 border-amber-200 font-bold',
    label: 'Activity / Hands-on'
  },
  quiz: {
    bg: 'bg-purple-600',
    border: 'border-purple-700',
    text: 'text-white',
    badge: 'bg-purple-50 text-purple-900 border-purple-200 font-bold',
    label: 'Quiz / Exam'
  },
  no_class: {
    bg: 'bg-rose-600',
    border: 'border-rose-700',
    text: 'text-white',
    badge: 'bg-rose-50 text-rose-900 border-rose-200 font-bold',
    label: 'No Class / Holiday'
  },
  half_day: {
    bg: 'bg-indigo-600',
    border: 'border-indigo-700',
    text: 'text-white',
    badge: 'bg-indigo-50 text-indigo-900 border-indigo-200 font-bold',
    label: 'Half Day Class'
  },
  event_only: {
    bg: 'bg-sky-600',
    border: 'border-sky-700',
    text: 'text-white',
    badge: 'bg-sky-50 text-sky-900 border-sky-200 font-bold',
    label: 'School Event'
  },
};

const MONTH_NAMES = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December'
];

const DAY_NAMES = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

// Helper to check for overlapping time intervals (HH:MM format)
function isTimeOverlap(startA, endA, startB, endB) {
  if (!startA || !endA || !startB || !endB) return false;
  return startA < endB && startB < endA;
}

// Check for conflicting events on the same date
function checkTimeConflict(events, dateStr, timeStart, timeEnd, excludeEventId = null) {
  if (!events || !dateStr || !timeStart || !timeEnd) return null;
  const sameDayEvents = events.filter(e => e.date === dateStr && e.id !== excludeEventId);
  for (const evt of sameDayEvents) {
    if (evt.time_start && evt.time_end && isTimeOverlap(timeStart, timeEnd, evt.time_start, evt.time_end)) {
      return evt;
    }
  }
  return null;
}

// Calculate week number automatically relative to school year start date
function calculateWeekNumber(eventDateStr, syStartDateStr) {
  if (!eventDateStr || !syStartDateStr) return 1;
  const evtDate = new Date(eventDateStr);
  const startDate = new Date(syStartDateStr);
  const diffTime = evtDate.getTime() - startDate.getTime();
  if (isNaN(diffTime) || diffTime < 0) return 1;
  const diffDays = Math.floor(diffTime / (1000 * 3600 * 24));
  return Math.floor(diffDays / 7) + 1;
}

// Format 24h time to friendly 12h AM/PM format
function formatTime12h(timeStr) {
  if (!timeStr) return '';
  const [h, m] = timeStr.split(':').map(Number);
  if (isNaN(h)) return timeStr;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${ampm}`;
}

// Helper: build calendar grid for a given month
function buildMonthGrid(year, month) {
  const firstDay = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  return cells;
}

function isoDate(year, month, day) {
  const mm = String(month + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

// ── Main Component ──────────────────────────────────────────────────────────
export default function Schedule() {
  // Data state
  const [schedulesList, setSchedulesList]   = useState([]);
  const [activeSchedule, setActiveSchedule] = useState(null);
  const [loading, setLoading]               = useState(true);

  // Calendar navigation
  const [viewYear,  setViewYear]  = useState(new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(new Date().getMonth());

  // Generator modal
  const [showModal,    setShowModal]    = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [bowFile,      setBowFile]      = useState(null);
  const [calFile,      setCalFile]      = useState(null);
  const [syStart,      setSyStart]      = useState('2026-07-02');
  const [syEnd,        setSyEnd]        = useState('2026-10-30');
  const [sectionName,  setSectionName]  = useState('3-Mabait');
  const [subject,      setSubject]      = useState('Mathematics');
  const [tSched, setTSched] = useState({
    monday:    { enabled: true,  time_start: '13:30', time_end: '14:30' },
    tuesday:   { enabled: true,  time_start: '13:30', time_end: '14:30' },
    wednesday: { enabled: true,  time_start: '13:30', time_end: '14:30' },
    thursday:  { enabled: true,  time_start: '13:30', time_end: '14:30' },
    friday:    { enabled: true,  time_start: '13:30', time_end: '14:30' },
    saturday:  { enabled: false, time_start: '08:00', time_end: '09:00' },
    sunday:    { enabled: false, time_start: '08:00', time_end: '09:00' },
  });

  // New Task Prompt Modal state (Only asks for task, type, date, time)
  const [showNewTaskModal, setShowNewTaskModal] = useState(false);
  const [newTaskForm, setNewTaskForm] = useState({
    date: '',
    topic: '',
    pattern_type: 'discussion',
    time_start: '13:30',
    time_end: '14:30'
  });

  // Edit event modal
  const [editEvent, setEditEvent] = useState(null);
  const [editForm,  setEditForm]  = useState({});

  // Drag-and-drop state
  const [dragEvt, setDragEvt]     = useState(null);

  // Error / toast
  const [errorMsg, setErrorMsg]   = useState('');
  const [toastMsg, setToastMsg]   = useState('');

  // Schedule selector
  const [activeId, setActiveId]   = useState('');
  const [showDeleteScheduleConfirm, setShowDeleteScheduleConfirm] = useState(false);
  const [isDeletingSchedule, setIsDeletingSchedule] = useState(false);

  // Data loading
  const loadAll = useCallback(async () => {
    setLoading(true);
    const list = await fetchSchedules();
    setSchedulesList(list);
    if (list.length > 0) {
      const first = list[0];
      setActiveId(first.schedule_id);
      const data = await fetchScheduleById(first.schedule_id);
      if (data) {
        setActiveSchedule(data);
        if (data.events?.length) {
          const d = new Date(data.events[0].date);
          setViewYear(d.getFullYear());
          setViewMonth(d.getMonth());
        }
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const selectSchedule = async (id) => {
    setActiveId(id);
    const data = await fetchScheduleById(id);
    if (data) {
      setActiveSchedule(data);
      if (data.events?.length) {
        const d = new Date(data.events[0].date);
        setViewYear(d.getFullYear());
        setViewMonth(d.getMonth());
      }
    }
  };

  const persistSchedule = async (updatedSchedule) => {
    setActiveSchedule(updatedSchedule);
    await updateScheduleApi(
      `${updatedSchedule.schedule_id}.json`,
      updatedSchedule
    );
  };

  const handleDeleteSchedule = async () => {
    if (!activeSchedule) return;
    setIsDeletingSchedule(true);
    await deleteScheduleApi(`${activeSchedule.schedule_id}.json`);
    setIsDeletingSchedule(false);
    setShowDeleteScheduleConfirm(false);
    setActiveSchedule(null);
    setActiveId('');
    await loadAll();
  };

  // Generate schedule
  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!bowFile) {
      setErrorMsg('A Budget of Work (BOW) PDF file is required.');
      return;
    }
    setIsGenerating(true);
    setErrorMsg('');

    const formData = new FormData();
    formData.append('sy_start_date', syStart);
    formData.append('sy_end_date', syEnd);
    formData.append('section_name', sectionName);
    formData.append('subject', subject);
    formData.append('teacher_schedule', JSON.stringify(tSched));
    formData.append('bow_file', bowFile);
    if (calFile) formData.append('calendar_file', calFile);

    const result = await generateScheduleApi(formData);
    setIsGenerating(false);

    if (result?.error) {
      setErrorMsg(result.message);
      return;
    }

    setShowModal(false);
    toast('Schedule generated successfully!');
    await loadAll();
    if (result?.schedule_id) {
      setActiveSchedule(result);
      setActiveId(result.schedule_id);
      if (result.events?.length) {
        const d = new Date(result.events[0].date);
        setViewYear(d.getFullYear());
        setViewMonth(d.getMonth());
      }
    }
  };

  // Add new task prompt
  const openNewTaskPrompt = (dateStr) => {
    setNewTaskForm({
      date: dateStr,
      topic: '',
      pattern_type: 'discussion',
      time_start: '13:30',
      time_end: '14:30'
    });
    setShowNewTaskModal(true);
  };

  const handleSaveNewTask = async (e) => {
    e.preventDefault();
    if (!activeSchedule) return;
    
    // Validation 1: Topic non-empty
    if (!newTaskForm.topic.trim()) {
      setErrorMsg('Please enter a topic or title for this task.');
      return;
    }

    // Validation 2: Time End must be after Time Start
    if (newTaskForm.time_end <= newTaskForm.time_start) {
      setErrorMsg(`End time (${formatTime12h(newTaskForm.time_end)}) must be after start time (${formatTime12h(newTaskForm.time_start)}).`);
      return;
    }

    // Calculate Week number automatically based on date & school year start date
    const calculatedWeek = calculateWeekNumber(
      newTaskForm.date,
      activeSchedule.school_year?.start_date || syStart
    );

    const newEvt = {
      id: `evt_${Date.now()}`,
      date: newTaskForm.date,
      time_start: newTaskForm.time_start,
      time_end: newTaskForm.time_end,
      pattern_type: newTaskForm.pattern_type,
      topic: newTaskForm.topic.trim(),
      term: 'Term 1',
      week: calculatedWeek,
      unit: '',
      notes: '',
      section: activeSchedule.section,
      subject: activeSchedule.subject,
      is_overridden: true,
    };

    const updated = { ...activeSchedule, events: [...activeSchedule.events, newEvt] };
    await persistSchedule(updated);
    setShowNewTaskModal(false);
    toast(`Task "${newEvt.topic}" added on ${newEvt.date} (Week ${calculatedWeek})!`);
  };

  // Edit event
  const openEdit = (evt) => {
    setEditEvent(evt);
    setEditForm({ ...evt });
  };

  const saveEdit = async () => {
    if (!activeSchedule || !editEvent) return;

    if (!editForm.topic?.trim()) {
      setErrorMsg('Topic title cannot be empty.');
      return;
    }

    if (editForm.time_end <= editForm.time_start) {
      setErrorMsg(`End time (${formatTime12h(editForm.time_end)}) must be after start time (${formatTime12h(editForm.time_start)}).`);
      return;
    }

    // Recalculate week if date changed during edit
    const calculatedWeek = calculateWeekNumber(
      editForm.date,
      activeSchedule.school_year?.start_date || syStart
    );

    const updated = {
      ...activeSchedule,
      events: activeSchedule.events.map(e =>
        e.id === editEvent.id ? { ...editForm, week: calculatedWeek, is_overridden: true } : e
      ),
    };
    await persistSchedule(updated);
    setEditEvent(null);
    toast('Event updated and saved!');
  };

  // Delete event
  const deleteEvent = async (evtId) => {
    if (!activeSchedule) return;
    const updated = { ...activeSchedule, events: activeSchedule.events.filter(e => e.id !== evtId) };
    await persistSchedule(updated);
    toast('Event removed.');
  };

  // Drag and drop
  const onDragStart = (evt) => setDragEvt(evt);

  const onDropCell = async (targetDate) => {
    if (!dragEvt || !activeSchedule) return;
    
    const conflict = checkTimeConflict(
      activeSchedule.events,
      targetDate,
      dragEvt.time_start,
      dragEvt.time_end,
      dragEvt.id
    );

    const calculatedWeek = calculateWeekNumber(
      targetDate,
      activeSchedule.school_year?.start_date || syStart
    );

    if (conflict) {
      toast(`⚠️ Note: Moved to ${targetDate}, but conflicts with "${conflict.topic}" (${formatTime12h(conflict.time_start)}-${formatTime12h(conflict.time_end)})`);
    } else {
      toast(`Event moved to ${targetDate} (Week ${calculatedWeek}).`);
    }

    const updated = {
      ...activeSchedule,
      events: activeSchedule.events.map(e =>
        e.id === dragEvt.id ? { ...e, date: targetDate, week: calculatedWeek, is_overridden: true } : e
      ),
    };
    await persistSchedule(updated);
    setDragEvt(null);
  };

  // Toast
  const toast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  };

  // Events map (sorted chronologically by time_start for each date)
  const eventsMap = {};
  (activeSchedule?.events || []).forEach(e => {
    if (!eventsMap[e.date]) eventsMap[e.date] = [];
    eventsMap[e.date].push(e);
  });

  // Sort events chronologically by start time for each day cell
  Object.keys(eventsMap).forEach(date => {
    eventsMap[date].sort((a, b) => (a.time_start || '').localeCompare(b.time_start || ''));
  });

  const cells = buildMonthGrid(viewYear, viewMonth);
  const today = new Date().toISOString().split('T')[0];

  // Validation checks for New Task Form
  const isInvalidTimeOrder = newTaskForm.time_end && newTaskForm.time_start && newTaskForm.time_end <= newTaskForm.time_start;

  const newTaskConflict = showNewTaskModal && !isInvalidTimeOrder ? checkTimeConflict(
    activeSchedule?.events || [],
    newTaskForm.date,
    newTaskForm.time_start,
    newTaskForm.time_end
  ) : null;

  // Validation checks for Edit Form
  const isEditInvalidTimeOrder = editForm.time_end && editForm.time_start && editForm.time_end <= editForm.time_start;

  const editConflict = editEvent && !isEditInvalidTimeOrder ? checkTimeConflict(
    activeSchedule?.events || [],
    editForm.date,
    editForm.time_start,
    editForm.time_end,
    editEvent.id
  ) : null;

  return (
    <div className="mx-auto max-w-7xl font-sans text-slate-700">
      {/* Toast Alert Banner */}
      {toastMsg && (
        <div className="fixed top-6 right-6 z-50 flex items-center gap-3 rounded-xl bg-teal-700 px-5 py-3.5 text-base font-semibold text-white shadow-xl animate-fade-in border border-teal-500">
          <Sparkles size={20} className="text-amber-300" /> {toastMsg}
        </div>
      )}

      {/* Header */}
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <span className="inline-block rounded-lg bg-teal-100/80 px-3 py-1 text-xs font-bold uppercase tracking-wider text-teal-800">
            Teacher Schedule Assistant
          </span>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-slate-800 tracking-tight">
            Academic Calendar
          </h1>
          <p className="mt-1 text-base font-medium text-slate-500">
            Easily manage your weekly lessons, quizzes, and class schedules with clear text and simple controls.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {schedulesList.length > 1 && (
            <select
              value={activeId}
              onChange={e => selectSchedule(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs outline-none focus:border-teal-600"
            >
              {schedulesList.map(s => (
                <option key={s.schedule_id} value={s.schedule_id}>
                  {s.section} — {s.subject} ({s.total_events} events)
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-base font-bold text-white shadow-md hover:bg-teal-700 transition"
          >
            <FileUp size={19} /> Generate AI Schedule
          </button>
          {activeSchedule && (
            <button
              onClick={() => setShowDeleteScheduleConfirm(true)}
              className="grid h-11 w-11 place-items-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 transition hover:bg-rose-100"
              title="Delete current schedule"
            >
              <Trash2 size={18} />
            </button>
          )}
        </div>
      </header>

      {/* Instructions Banner for Teachers */}
      <div className="mb-5 flex items-center justify-between gap-4 rounded-xl bg-amber-50/80 border border-amber-200/90 p-4 text-slate-700 shadow-xs">
        <div className="flex items-center gap-3">
          <Info size={22} className="text-amber-600 shrink-0" />
          <p className="text-sm sm:text-base font-medium">
            <strong className="font-bold text-amber-900">Teacher Tip:</strong> Move your mouse over any day to see the <span className="inline-flex items-center gap-0.5 rounded bg-teal-600 text-white px-1.5 py-0.5 text-xs font-bold">+ Add Task</span> button. Events are automatically sorted chronologically!
          </p>
        </div>
      </div>

      {/* Category Legend Tags */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mr-1">Schedule Types:</span>
        {Object.entries(PATTERN_STYLES).map(([type, s]) => (
          <span key={type} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1 text-xs sm:text-sm ${s.badge}`}>
            <span className={`h-2.5 w-2.5 rounded-full ${s.bg}`} />
            {s.label}
          </span>
        ))}
      </div>

      {loading ? (
        <div className="py-28 text-center text-lg font-medium text-slate-400">Loading academic schedule…</div>
      ) : !activeSchedule ? (
        <div className="py-28 text-center text-lg font-medium text-slate-400">
          No schedule found. Click <strong>Generate AI Schedule</strong> above to start.
        </div>
      ) : (
        <>
          {/* Active Schedule Info Bar */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-lg bg-teal-600 px-3 py-1 text-sm font-bold text-white">
                Section: {activeSchedule.section}
              </span>
              <span className="rounded-lg bg-amber-600 px-3 py-1 text-sm font-bold text-white">
                Subject: {activeSchedule.subject}
              </span>
              <span className="text-sm font-semibold text-slate-500">
                School Year: {activeSchedule.school_year?.start_date} → {activeSchedule.school_year?.end_date}
              </span>
            </div>
            <span className="text-sm font-bold text-teal-800 bg-teal-50 px-3 py-1 rounded-lg border border-teal-100">
              {activeSchedule.total_events} Total Events Scheduled
            </span>
          </div>

          {/* ── CALENDAR VIEW CONTAINER ─────────────────────────────────── */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            
            {/* Month & Navigation Bar */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50/70">
              <button 
                onClick={prevMonth} 
                className="flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 px-3.5 py-2 text-sm font-bold text-slate-700 hover:bg-teal-50 hover:border-teal-300 transition"
              >
                <ChevronLeft size={20} /> Previous Month
              </button>
              
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-800 tracking-tight">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </h2>
              
              <button 
                onClick={nextMonth} 
                className="flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 px-3.5 py-2 text-sm font-bold text-slate-700 hover:bg-teal-50 hover:border-teal-300 transition"
              >
                Next Month <ChevronRight size={20} />
              </button>
            </div>

            {/* Days of Week Header */}
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-100/80">
              {DAY_NAMES.map(d => (
                <div key={d} className="py-2.5 text-center text-sm font-bold uppercase tracking-wider text-slate-600">
                  {d}
                </div>
              ))}
            </div>

            {/* Calendar Cells */}
            <div className="grid grid-cols-7 auto-rows-[minmax(120px,auto)] divide-x divide-y divide-slate-200 bg-slate-50/50">
              {cells.map((day, idx) => {
                if (!day) return <div key={`empty-${idx}`} className="bg-slate-100/40 min-h-[120px]" />;
                const dateStr = isoDate(viewYear, viewMonth, day);
                const cellEvts = eventsMap[dateStr] || [];
                const isToday = dateStr === today;

                return (
                  <div
                    key={dateStr}
                    className={`group relative min-h-[120px] p-2 transition-all duration-150
                      ${isToday ? 'bg-teal-50/60 ring-2 ring-inset ring-teal-400' : 'bg-white hover:bg-teal-50/30'}
                      ${dragEvt ? 'cursor-copy' : ''}
                    `}
                    onDragOver={e => { e.preventDefault(); }}
                    onDrop={() => onDropCell(dateStr)}
                  >
                    {/* Header line inside date cell: Date Number + Hover Plus Sign */}
                    <div className="mb-2 flex items-center justify-between">
                      <span className={`flex h-8 w-8 items-center justify-center rounded-full text-base font-bold
                        ${isToday ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700'}`}
                      >
                        {day}
                      </span>

                      <button
                        onClick={() => openNewTaskPrompt(dateStr)}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2 py-1 text-xs font-bold text-white shadow-xs opacity-0 group-hover:opacity-100 transition-opacity duration-200 hover:bg-teal-700 active:scale-95"
                        title={`Add a new task for ${dateStr}`}
                      >
                        <Plus size={14} /> Add Task
                      </button>
                    </div>

                    {/* Events List (Chronologically sorted) */}
                    <div className="space-y-1.5">
                      {cellEvts.map(evt => {
                        const s = PATTERN_STYLES[evt.pattern_type] || PATTERN_STYLES.discussion;
                        return (
                          <div
                            key={evt.id}
                            draggable
                            onDragStart={() => onDragStart(evt)}
                            onClick={() => openEdit(evt)}
                            title={`Click to edit event details: ${evt.topic}`}
                            className={`group/item flex flex-col gap-0.5 cursor-pointer rounded-lg p-2 text-xs sm:text-sm font-semibold shadow-xs
                              ${s.bg} ${s.text} transition hover:brightness-95 hover:shadow-sm select-none border-l-3 ${s.border}`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate leading-tight font-bold">{evt.topic}</span>
                              <button
                                onClick={e => { e.stopPropagation(); deleteEvent(evt.id); }}
                                className="rounded p-0.5 hover:bg-black/20 text-white/80 hover:text-white shrink-0"
                                title="Remove task"
                              >
                                <X size={14} />
                              </button>
                            </div>
                            
                            <div className="flex items-center gap-1 text-[11px] font-medium opacity-90">
                              <Clock size={11} />
                              <span>{formatTime12h(evt.time_start)} - {formatTime12h(evt.time_end)}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* ── NEW TASK PROMPT MODAL (Only asks for task, type, date, time) ─── */}
      {showNewTaskModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 sm:p-8 shadow-xl border border-slate-200">
            <div className="mb-5 flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-teal-700">New Task Creator</span>
                <h2 className="font-display text-2xl font-bold text-slate-800">
                  Add Task for {newTaskForm.date}
                </h2>
              </div>
              <button 
                onClick={() => setShowNewTaskModal(false)} 
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X size={22} />
              </button>
            </div>

            {/* Invalid Time Range Warning */}
            {isInvalidTimeOrder && (
              <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-rose-900 text-sm font-semibold flex items-start gap-2.5">
                <AlertTriangle size={20} className="text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="block font-bold text-rose-950">Invalid Time Sequence!</strong>
                  End time ({formatTime12h(newTaskForm.time_end)}) cannot be before or equal to start time ({formatTime12h(newTaskForm.time_start)}).
                </div>
              </div>
            )}

            {/* Time Conflict Alert Box */}
            {newTaskConflict && (
              <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-amber-900 text-sm font-semibold flex items-start gap-2.5">
                <AlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-sm font-bold text-amber-950">Time Conflict Detected!</strong>
                  This time overlaps with <u>"{newTaskConflict.topic}"</u> ({formatTime12h(newTaskConflict.time_start)} - {formatTime12h(newTaskConflict.time_end)}).
                </div>
              </div>
            )}

            <form onSubmit={handleSaveNewTask} className="space-y-4 text-sm font-medium">
              
              {/* 1. Task Title */}
              <div>
                <label className="mb-1 block text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-600">
                  Task / Lesson Topic <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Introduction to Fractions"
                  value={newTaskForm.topic}
                  onChange={e => setNewTaskForm(f => ({ ...f, topic: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 p-3 text-base font-semibold text-slate-800 outline-none focus:border-teal-600"
                  required
                />
              </div>

              {/* 2. Category Type */}
              <div>
                <label className="mb-1 block text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-600">
                  Schedule Type / Activity Pattern
                </label>
                <select
                  value={newTaskForm.pattern_type}
                  onChange={e => setNewTaskForm(f => ({ ...f, pattern_type: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 p-3 text-base font-semibold text-slate-800 outline-none focus:border-teal-600"
                >
                  <option value="discussion">Discussion / Lesson</option>
                  <option value="activity">Activity / Exercise</option>
                  <option value="quiz">Quiz / Assessment</option>
                  <option value="event_only">School Event</option>
                  <option value="half_day">Half Day Class</option>
                  <option value="no_class">No Class / Holiday</option>
                </select>
              </div>

              {/* 3. Date & 4. Time Range */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">Date</label>
                  <input
                    type="date"
                    value={newTaskForm.date}
                    onChange={e => setNewTaskForm(f => ({ ...f, date: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-teal-600"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">Start Time</label>
                  <input
                    type="time"
                    value={newTaskForm.time_start}
                    onChange={e => setNewTaskForm(f => ({ ...f, time_start: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-teal-600"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">End Time</label>
                  <input
                    type="time"
                    value={newTaskForm.time_end}
                    onChange={e => setNewTaskForm(f => ({ ...f, time_end: e.target.value }))}
                    className={`w-full rounded-xl border p-2.5 text-sm font-semibold outline-none ${
                      isInvalidTimeOrder ? 'border-rose-400 bg-rose-50 text-rose-900' : 'border-slate-300 text-slate-800 focus:border-teal-600'
                    }`}
                    required
                  />
                </div>
              </div>

              {/* Calculated Week Notification */}
              <div className="rounded-xl bg-teal-50 border border-teal-100 p-3 text-xs font-semibold text-teal-800 flex items-center gap-2">
                <Info size={16} className="text-teal-600 shrink-0" />
                <span>
                  Week number will be automatically calculated as <strong>Week {calculateWeekNumber(newTaskForm.date, activeSchedule?.school_year?.start_date || syStart)}</strong>.
                </span>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewTaskModal(false)}
                  className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isInvalidTimeOrder}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm sm:text-base font-bold text-white shadow-md hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <CheckCircle2 size={18} /> Add Task to Calendar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── EDIT EVENT MODAL ─────────────────────────────────────────────── */}
      {editEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 sm:p-8 shadow-xl border border-slate-200">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-xl font-bold text-slate-800">Edit Task / Event</h3>
              <button onClick={() => setEditEvent(null)} className="p-1 text-slate-400 hover:text-slate-700"><X size={22} /></button>
            </div>

            {/* Invalid Time Sequence Warning */}
            {isEditInvalidTimeOrder && (
              <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 p-3 text-rose-900 text-sm font-semibold flex items-start gap-2">
                <AlertTriangle size={18} className="text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Invalid Time Sequence!</strong> End time ({formatTime12h(editForm.time_end)}) cannot be before or equal to start time ({formatTime12h(editForm.time_start)}).
                </div>
              </div>
            )}

            {/* Edit Conflict Warning */}
            {editConflict && (
              <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 p-3 text-amber-900 text-sm font-semibold flex items-start gap-2">
                <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Time Conflict Warning:</strong> Overlaps with "{editConflict.topic}" ({formatTime12h(editConflict.time_start)} - {formatTime12h(editConflict.time_end)}).
                </div>
              </div>
            )}

            <div className="space-y-4 text-sm font-medium">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">Topic Title</label>
                <input type="text" value={editForm.topic || ''}
                  onChange={e => setEditForm(f => ({ ...f, topic: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-base font-semibold text-slate-800 outline-none focus:border-teal-600" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">Date</label>
                  <input type="date" value={editForm.date || ''}
                    onChange={e => setEditForm(f => ({ ...f, date: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-teal-600" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">Start Time</label>
                  <input type="time" value={editForm.time_start || ''}
                    onChange={e => setEditForm(f => ({ ...f, time_start: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 p-2 text-xs font-semibold text-slate-800 outline-none focus:border-teal-600" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">End Time</label>
                  <input type="time" value={editForm.time_end || ''}
                    onChange={e => setEditForm(f => ({ ...f, time_end: e.target.value }))}
                    className={`w-full rounded-xl border p-2 text-xs font-semibold outline-none ${
                      isEditInvalidTimeOrder ? 'border-rose-400 bg-rose-50 text-rose-900' : 'border-slate-300 text-slate-800 focus:border-teal-600'
                    }`} />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">Category Type</label>
                <select value={editForm.pattern_type || 'discussion'}
                  onChange={e => setEditForm(f => ({ ...f, pattern_type: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-teal-600">
                  <option value="discussion">Discussion / Lesson</option>
                  <option value="activity">Activity / Exercise</option>
                  <option value="quiz">Quiz / Assessment</option>
                  <option value="no_class">No Class / Holiday</option>
                  <option value="half_day">Half Day Class</option>
                  <option value="event_only">School Event</option>
                </select>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-3 border-t border-slate-100 pt-3">
              <button onClick={() => setEditEvent(null)}
                className="rounded-xl px-4 py-2 text-sm font-bold text-slate-500 hover:bg-slate-100">Cancel</button>
              <button onClick={saveEdit}
                disabled={isEditInvalidTimeOrder}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs">
                <Save size={15} /> Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── AI GENERATOR MODAL ───────────────────────────────────────────── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white p-6 sm:p-8 shadow-xl border border-slate-200">
            <div className="mb-6 flex items-start justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-teal-700">Automated Academic Planner</span>
                <h2 className="font-display text-2xl font-bold text-slate-800">Generate School Schedule</h2>
              </div>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-700"><X size={22} /></button>
            </div>

            {errorMsg && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-semibold text-rose-800 flex items-start gap-2">
                <X size={16} className="shrink-0 mt-0.5 text-rose-600" />
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleGenerate} className="space-y-4 font-medium">
              
              {/* BOW PDF */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <FileText size={16} className="text-teal-600" />
                  Budget of Work (BOW) PDF <span className="text-rose-600">*</span>
                </label>
                <input
                  type="file" accept=".pdf"
                  onChange={e => setBowFile(e.target.files[0] || null)}
                  className="w-full cursor-pointer text-sm text-slate-700 file:mr-4 file:cursor-pointer file:rounded-xl file:border-0 file:bg-teal-600 file:px-4 file:py-2 file:text-sm file:font-bold file:text-white hover:file:bg-teal-700"
                />
              </div>

              {/* Class Calendar file input (Image / PDF) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <ImageIcon size={16} className="text-teal-600" />
                  Class Calendar (Image / PDF) — optional
                </label>
                <input
                  type="file" accept="image/*,.pdf"
                  onChange={e => setCalFile(e.target.files[0] || null)}
                  className="w-full cursor-pointer text-sm text-slate-700 file:mr-4 file:cursor-pointer file:rounded-xl file:border-0 file:bg-teal-600 file:px-4 file:py-2 file:text-sm file:font-bold file:text-white hover:file:bg-teal-700"
                />
                <p className="mt-1.5 text-xs font-normal text-slate-500">
                  Vision AI performs OCR to extract all no-class dates, holidays, and exam weeks.
                </p>
              </div>

              {/* Start/End Dates */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-700">Start SY Date</label>
                  <input type="date" value={syStart} onChange={e => setSyStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-semibold outline-none focus:border-teal-600" required />
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-700">End SY Date</label>
                  <input type="date" value={syEnd} onChange={e => setSyEnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-semibold outline-none focus:border-teal-600" required />
                </div>
              </div>

              {/* Section & Subject */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-700">Section Name</label>
                  <input type="text" value={sectionName} onChange={e => setSectionName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-semibold outline-none focus:border-teal-600" required />
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-700">Subject</label>
                  <input type="text" value={subject} onChange={e => setSubject(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm font-semibold outline-none focus:border-teal-600" required />
                </div>
              </div>

              {/* Weekly Schedule */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <label className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Clock size={16} className="text-teal-600" />
                  Weekly Teaching Schedule
                </label>
                <div className="space-y-2">
                  {Object.keys(tSched).map(day => {
                    const cfg = tSched[day];
                    return (
                      <div key={day} className="flex items-center gap-3 rounded-xl bg-white p-2.5 text-sm border border-slate-200">
                        <label className="flex w-32 cursor-pointer items-center gap-2 font-bold capitalize">
                          <input type="checkbox" checked={cfg.enabled}
                            onChange={e => setTSched(prev => ({ ...prev, [day]: { ...cfg, enabled: e.target.checked } }))}
                            className="h-4 w-4 rounded accent-teal-600"
                          />
                          {day}
                        </label>
                        {cfg.enabled ? (
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-500 font-semibold">Start:</span>
                            <input type="time" value={cfg.time_start}
                              onChange={e => setTSched(prev => ({ ...prev, [day]: { ...cfg, time_start: e.target.value } }))}
                              className="rounded-lg border border-slate-300 p-1 font-semibold" />
                            <span className="text-xs text-slate-500 font-semibold">End:</span>
                            <input type="time" value={cfg.time_end}
                              onChange={e => setTSched(prev => ({ ...prev, [day]: { ...cfg, time_end: e.target.value } }))}
                              className="rounded-lg border border-slate-300 p-1 font-semibold" />
                          </div>
                        ) : (
                          <span className="italic text-slate-400">No class</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-3">
                <button type="button" onClick={() => setShowModal(false)}
                  className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-100">
                  Cancel
                </button>
                <button type="submit" disabled={isGenerating}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-base font-bold text-white shadow-md hover:bg-teal-700 disabled:opacity-50 transition">
                  {isGenerating
                    ? <><RefreshCw size={18} className="animate-spin" /> Generating Schedule…</>
                    : <><Sparkles size={18} /> Generate Schedule</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={showDeleteScheduleConfirm}
        title="Delete this schedule?"
        message="This permanently deletes the current schedule and all of its events. This cannot be undone."
        confirmLabel="Delete schedule"
        isConfirming={isDeletingSchedule}
        onCancel={() => setShowDeleteScheduleConfirm(false)}
        onConfirm={handleDeleteSchedule}
      />
    </div>
  );
}