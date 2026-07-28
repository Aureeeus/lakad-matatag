import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  CalendarDays, FileUp, Sparkles, Plus, Edit2, Save, Trash2,
  X, Clock, RefreshCw, ChevronLeft, ChevronRight, FileText,
  Image as ImageIcon, BookOpen, Download
} from 'lucide-react';
import {
  fetchSchedules, fetchScheduleById,
  generateScheduleApi, updateScheduleApi, deleteScheduleApi
} from '../services/api';

// ── Colour tokens per pattern type ─────────────────────────────────────────
const PATTERN_STYLES = {
  discussion: { bg: 'bg-teal-500',   border: 'border-teal-600',   text: 'text-white', badge: 'bg-teal-100 text-teal-800 border-teal-300' },
  activity:   { bg: 'bg-orange-500', border: 'border-orange-600', text: 'text-white', badge: 'bg-orange-100 text-orange-800 border-orange-300' },
  quiz:       { bg: 'bg-amber-500',  border: 'border-amber-600',  text: 'text-white', badge: 'bg-amber-100 text-amber-800 border-amber-300' },
  no_class:   { bg: 'bg-rose-400',   border: 'border-rose-500',   text: 'text-white', badge: 'bg-rose-100 text-rose-800 border-rose-300' },
  half_day:   { bg: 'bg-purple-400', border: 'border-purple-500', text: 'text-white', badge: 'bg-purple-100 text-purple-800 border-purple-300' },
  event_only: { bg: 'bg-sky-400',    border: 'border-sky-500',    text: 'text-white', badge: 'bg-sky-100 text-sky-800 border-sky-300' },
};

const MONTH_NAMES = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December'
];

const DAY_NAMES = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

// ── Helper: build calendar grid for a given month ──────────────────────────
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
  // ── Data state ──────────────────────────────────────────────────────────
  const [schedulesList, setSchedulesList]   = useState([]);
  const [activeSchedule, setActiveSchedule] = useState(null);
  const [loading, setLoading]               = useState(true);

  // ── Calendar navigation ─────────────────────────────────────────────────
  const [viewYear,  setViewYear]  = useState(new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(new Date().getMonth());

  // ── Generator modal ─────────────────────────────────────────────────────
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

  // ── Edit event modal ─────────────────────────────────────────────────────
  const [editEvent,  setEditEvent]  = useState(null);   // event being edited
  const [editForm,   setEditForm]   = useState({});

  // ── Drag-and-drop state ──────────────────────────────────────────────────
  const [dragEvt, setDragEvt]     = useState(null);  // { event, originDate }

  // ── Error / toast ────────────────────────────────────────────────────────
  const [errorMsg, setErrorMsg]   = useState('');
  const [toastMsg, setToastMsg]   = useState('');

  // ── Schedule selector ────────────────────────────────────────────────────
  const [activeId, setActiveId]   = useState('');

  // ========================================================================
  // Data loading
  // ========================================================================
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
        // Navigate calendar to first event month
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

  // ========================================================================
  // Save helper — persists updated events array back to backend
  // ========================================================================
  const persistSchedule = async (updatedSchedule) => {
    setActiveSchedule(updatedSchedule);
    await updateScheduleApi(
      `${updatedSchedule.schedule_id}.json`,
      updatedSchedule
    );
  };

  // ========================================================================
  // Generate schedule
  // ========================================================================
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
    toast('Schedule generated and saved to backend!');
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

  // ========================================================================
  // Edit event
  // ========================================================================
  const openEdit = (evt) => {
    setEditEvent(evt);
    setEditForm({ ...evt });
  };

  const saveEdit = async () => {
    if (!activeSchedule || !editEvent) return;
    const updated = {
      ...activeSchedule,
      events: activeSchedule.events.map(e =>
        e.id === editEvent.id ? { ...editForm, is_overridden: true } : e
      ),
    };
    await persistSchedule(updated);
    setEditEvent(null);
    toast('Event updated and saved!');
  };

  // ========================================================================
  // Delete event
  // ========================================================================
  const deleteEvent = async (evtId) => {
    if (!activeSchedule) return;
    const updated = { ...activeSchedule, events: activeSchedule.events.filter(e => e.id !== evtId) };
    await persistSchedule(updated);
    toast('Event removed.');
  };

  // ========================================================================
  // Add event to a date (clicked empty cell)
  // ========================================================================
  const addEventOnDate = async (dateStr) => {
    if (!activeSchedule) return;
    const newEvt = {
      id: `evt_${Date.now()}`,
      date: dateStr,
      time_start: '13:30',
      time_end: '14:30',
      pattern_type: 'discussion',
      topic: 'New Topic',
      term: 'Term 1',
      week: 1,
      unit: '',
      section: activeSchedule.section,
      subject: activeSchedule.subject,
      is_overridden: true,
    };
    const updated = { ...activeSchedule, events: [...activeSchedule.events, newEvt] };
    await persistSchedule(updated);
    toast('New event added!');
  };

  // ========================================================================
  // Drag-and-drop: move event to a new date
  // ========================================================================
  const onDragStart = (evt) => setDragEvt(evt);

  const onDropCell = async (targetDate) => {
    if (!dragEvt || !activeSchedule) return;
    const updated = {
      ...activeSchedule,
      events: activeSchedule.events.map(e =>
        e.id === dragEvt.id ? { ...e, date: targetDate, is_overridden: true } : e
      ),
    };
    await persistSchedule(updated);
    setDragEvt(null);
    toast(`Event moved to ${targetDate}.`);
  };

  // ========================================================================
  // Helpers
  // ========================================================================
  const toast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  };

  // Build events map: { 'YYYY-MM-DD': [evt, ...] }
  const eventsMap = {};
  (activeSchedule?.events || []).forEach(e => {
    if (!eventsMap[e.date]) eventsMap[e.date] = [];
    eventsMap[e.date].push(e);
  });

  const cells = buildMonthGrid(viewYear, viewMonth);
  const today = new Date().toISOString().split('T')[0];

  // ========================================================================
  // Render
  // ========================================================================
  return (
    <div className="mx-auto max-w-7xl">
      {/* Toast */}
      {toastMsg && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-3 rounded-xl bg-teal-600 px-5 py-3.5 text-sm font-bold text-white shadow-lift animate-fade-in">
          <Sparkles size={18} /> {toastMsg}
        </div>
      )}

      {/* Header */}
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-teal-600">
            Multimodal AI · Custom Algorithm · Calendar UI
          </p>
          <h1 className="mt-1.5 font-display text-4xl text-ink">Academic Schedule</h1>
          <p className="mt-1 text-sm font-semibold text-ink/55">
            AI extracts from BOW PDF & calendar image → deterministic Discussion → Activity → Quiz engine.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {schedulesList.length > 1 && (
            <select
              value={activeId}
              onChange={e => selectSchedule(e.target.value)}
              className="rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-xs font-bold text-ink outline-none"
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
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-extrabold text-white shadow-soft hover:bg-teal-700 transition"
          >
            <FileUp size={17} /> Generate Schedule
          </button>
        </div>
      </header>

      {/* Legend */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {Object.entries(PATTERN_STYLES).map(([type, s]) => (
          <span key={type} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold uppercase ${s.badge}`}>
            <span className={`h-2 w-2 rounded-full ${s.bg}`} />
            {type.replace('_', ' ')}
          </span>
        ))}
        <span className="ml-auto text-xs font-semibold text-ink/50">
          Drag events between dates to reschedule • Click to edit
        </span>
      </div>

      {loading ? (
        <div className="py-24 text-center text-ink/40 font-semibold">Loading schedule from backend…</div>
      ) : !activeSchedule ? (
        <div className="py-24 text-center text-ink/40 font-semibold">
          No schedule yet — click <strong>Generate Schedule</strong> to begin.
        </div>
      ) : (
        <>
          {/* Schedule Meta Bar */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-paper p-4 shadow-soft">
            <div className="flex items-center gap-3">
              <span className="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-extrabold text-teal-700">
                {activeSchedule.section}
              </span>
              <span className="rounded-lg bg-orange-50 px-2.5 py-1 text-xs font-extrabold text-orange-700">
                {activeSchedule.subject}
              </span>
              <span className="text-xs text-ink/50 font-semibold">
                SY {activeSchedule.school_year?.start_date} → {activeSchedule.school_year?.end_date}
              </span>
            </div>
            <span className="text-xs font-semibold text-ink/40">
              {activeSchedule.total_events} total events
            </span>
          </div>

          {/* ── CALENDAR VIEW ───────────────────────────────────────────── */}
          <div className="overflow-hidden rounded-2xl border border-ink/10 bg-paper shadow-soft">
            {/* Month Navigation */}
            <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4">
              <button onClick={prevMonth} className="rounded-lg p-1.5 hover:bg-ink/5 transition">
                <ChevronLeft size={20} className="text-ink/60" />
              </button>
              <h2 className="font-display text-xl text-ink">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </h2>
              <button onClick={nextMonth} className="rounded-lg p-1.5 hover:bg-ink/5 transition">
                <ChevronRight size={20} className="text-ink/60" />
              </button>
            </div>

            {/* Day headers */}
            <div className="grid grid-cols-7 border-b border-ink/10">
              {DAY_NAMES.map(d => (
                <div key={d} className="py-2 text-center text-[11px] font-extrabold uppercase tracking-wider text-ink/40">
                  {d}
                </div>
              ))}
            </div>

            {/* Date cells */}
            <div className="grid grid-cols-7 auto-rows-[minmax(90px,auto)]">
              {cells.map((day, idx) => {
                if (!day) return <div key={`empty-${idx}`} className="border-b border-r border-ink/5 bg-ink/[0.015]" />;
                const dateStr = isoDate(viewYear, viewMonth, day);
                const cellEvts = eventsMap[dateStr] || [];
                const isToday = dateStr === today;

                return (
                  <div
                    key={dateStr}
                    className={`relative min-h-[90px] border-b border-r border-ink/5 p-1.5 transition
                      ${isToday ? 'bg-teal-50/60' : 'hover:bg-slate-50/60'}
                      ${dragEvt ? 'cursor-copy' : ''}
                    `}
                    onDragOver={e => { e.preventDefault(); }}
                    onDrop={() => onDropCell(dateStr)}
                    onDoubleClick={() => addEventOnDate(dateStr)}
                  >
                    {/* Date number */}
                    <div className={`mb-1 flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold
                      ${isToday ? 'bg-teal-600 text-white' : 'text-ink/70'}`}
                    >
                      {day}
                    </div>

                    {/* Events */}
                    <div className="space-y-0.5">
                      {cellEvts.slice(0, 3).map(evt => {
                        const s = PATTERN_STYLES[evt.pattern_type] || PATTERN_STYLES.discussion;
                        return (
                          <div
                            key={evt.id}
                            draggable
                            onDragStart={() => onDragStart(evt)}
                            onClick={() => openEdit(evt)}
                            title={`${evt.pattern_type.toUpperCase()}: ${evt.topic}`}
                            className={`group flex cursor-pointer items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[10px] font-bold leading-tight
                              ${s.bg} ${s.text} transition hover:opacity-90 select-none`}
                          >
                            <span className="truncate">{evt.topic}</span>
                            <button
                              onClick={e => { e.stopPropagation(); deleteEvent(evt.id); }}
                              className="ml-auto hidden group-hover:block opacity-70 hover:opacity-100"
                            >
                              <X size={10} />
                            </button>
                          </div>
                        );
                      })}
                      {cellEvts.length > 3 && (
                        <div className="text-[10px] font-bold text-ink/50 pl-1">
                          +{cellEvts.length - 3} more
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Calendar footer hint */}
            <div className="border-t border-ink/10 px-5 py-2.5 text-[11px] font-semibold text-ink/40">
              Double-click an empty cell to add a custom event · Drag events to reschedule · Click event to edit
            </div>
          </div>
        </>
      )}

      {/* ── GENERATOR MODAL ──────────────────────────────────────────────── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-paper p-6 sm:p-8 shadow-lift border border-ink/10">
            <div className="mb-6 flex items-start justify-between">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-widest text-teal-600">
                  Multimodal AI + Deterministic Algorithm
                </p>
                <h2 className="font-display text-2xl text-ink">New School Year Schedule</h2>
              </div>
              <button onClick={() => setShowModal(false)} className="text-ink/40 hover:text-ink mt-1">
                <X size={20} />
              </button>
            </div>

            {/* Error inside modal */}
            {errorMsg && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800 flex items-start gap-2">
                <X size={14} className="shrink-0 mt-0.5 text-rose-600" />
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleGenerate} className="space-y-4">

              {/* 1. BOW PDF */}
              <div className="rounded-2xl border border-ink/10 bg-white p-4">
                <label className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-ink/80">
                  <FileText size={15} className="text-teal-600" />
                  1 · Budget of Work (BOW) PDF <span className="text-rose-500">*</span>
                </label>
                <input
                  type="file" accept=".pdf"
                  onChange={e => setBowFile(e.target.files[0] || null)}
                  className="w-full cursor-pointer text-xs text-ink/70 file:mr-3 file:cursor-pointer file:rounded-xl file:border-0 file:bg-teal-50 file:px-4 file:py-2 file:text-xs file:font-extrabold file:text-teal-700 hover:file:bg-teal-100"
                />
                <p className="mt-1 text-[11px] text-ink/45">
                  AI will filter out headers/admin columns and extract only term, week, and topic sequences.
                </p>
              </div>

              {/* 2+3. SY Dates */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-ink/10 bg-white p-4">
                  <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-ink/80">
                    2 · Start SY Date
                  </label>
                  <input type="date" value={syStart} onChange={e => setSyStart(e.target.value)}
                    className="w-full rounded-xl border border-ink/15 p-2.5 text-xs outline-none focus:border-teal-600" required />
                </div>
                <div className="rounded-2xl border border-ink/10 bg-white p-4">
                  <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-ink/80">
                    3 · End SY Date
                  </label>
                  <input type="date" value={syEnd} onChange={e => setSyEnd(e.target.value)}
                    className="w-full rounded-xl border border-ink/15 p-2.5 text-xs outline-none focus:border-teal-600" required />
                </div>
              </div>

              {/* Section + Subject */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-ink/10 bg-white p-4">
                  <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-ink/80">Section</label>
                  <input type="text" value={sectionName} onChange={e => setSectionName(e.target.value)}
                    className="w-full rounded-xl border border-ink/15 p-2.5 text-xs outline-none focus:border-teal-600" required />
                </div>
                <div className="rounded-2xl border border-ink/10 bg-white p-4">
                  <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-ink/80">Subject</label>
                  <input type="text" value={subject} onChange={e => setSubject(e.target.value)}
                    className="w-full rounded-xl border border-ink/15 p-2.5 text-xs outline-none focus:border-teal-600" required />
                </div>
              </div>

              {/* 4. Teacher Weekly Schedule */}
              <div className="rounded-2xl border border-ink/10 bg-white p-4">
                <label className="mb-3 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-ink/80">
                  <Clock size={15} className="text-teal-600" />
                  4 · Teacher Weekly Schedule
                </label>
                <div className="space-y-2">
                  {Object.keys(tSched).map(day => {
                    const cfg = tSched[day];
                    return (
                      <div key={day} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 text-xs">
                        <label className="flex w-28 cursor-pointer items-center gap-2 font-bold capitalize">
                          <input type="checkbox" checked={cfg.enabled}
                            onChange={e => setTSched(prev => ({ ...prev, [day]: { ...cfg, enabled: e.target.checked } }))}
                            className="h-4 w-4 rounded accent-teal-600"
                          />
                          {day}
                        </label>
                        {cfg.enabled ? (
                          <div className="flex items-center gap-2">
                            <span className="text-ink/50">Start</span>
                            <input type="time" value={cfg.time_start}
                              onChange={e => setTSched(prev => ({ ...prev, [day]: { ...cfg, time_start: e.target.value } }))}
                              className="rounded-lg border border-ink/15 bg-white p-1 font-semibold" />
                            <span className="text-ink/50">End</span>
                            <input type="time" value={cfg.time_end}
                              onChange={e => setTSched(prev => ({ ...prev, [day]: { ...cfg, time_end: e.target.value } }))}
                              className="rounded-lg border border-ink/15 bg-white p-1 font-semibold" />
                          </div>
                        ) : (
                          <span className="italic text-ink/35">No class</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 5. Class Calendar image */}
              <div className="rounded-2xl border border-ink/10 bg-white p-4">
                <label className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-ink/80">
                  <ImageIcon size={15} className="text-teal-600" />
                  5 · Class Calendar (Image / PDF) — optional
                </label>
                <input type="file" accept="image/*,.pdf"
                  onChange={e => setCalFile(e.target.files[0] || null)}
                  className="w-full cursor-pointer text-xs text-ink/70 file:mr-3 file:cursor-pointer file:rounded-xl file:border-0 file:bg-teal-50 file:px-4 file:py-2 file:text-xs file:font-extrabold file:text-teal-700 hover:file:bg-teal-100"
                />
                <p className="mt-1 text-[11px] text-ink/45">
                  Vision AI performs OCR to extract all no-class dates, holidays, and exam weeks.
                </p>
              </div>

              {/* Submit */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)}
                  className="rounded-xl px-4 py-2.5 text-sm font-bold text-ink/60 hover:bg-ink/5">
                  Cancel
                </button>
                <button type="submit" disabled={isGenerating}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-6 py-2.5 text-sm font-extrabold text-white shadow-soft hover:bg-teal-700 disabled:opacity-50 transition">
                  {isGenerating
                    ? <><RefreshCw size={16} className="animate-spin" /> Generating…</>
                    : <><Sparkles size={16} /> Generate with AI + Algorithm</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── EDIT EVENT MODAL ─────────────────────────────────────────────── */}
      {editEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-paper p-6 shadow-lift border border-ink/10">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="font-display text-xl text-ink">Edit Schedule Event</h3>
              <button onClick={() => setEditEvent(null)} className="text-ink/40 hover:text-ink"><X size={18} /></button>
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-ink/70">Date</label>
                <input type="date" value={editForm.date}
                  onChange={e => setEditForm(f => ({ ...f, date: e.target.value }))}
                  className="w-full rounded-xl border border-ink/15 p-2.5 text-xs font-semibold outline-none focus:border-teal-600" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-ink/70">Time Start</label>
                  <input type="time" value={editForm.time_start}
                    onChange={e => setEditForm(f => ({ ...f, time_start: e.target.value }))}
                    className="w-full rounded-xl border border-ink/15 p-2.5 text-xs font-semibold outline-none focus:border-teal-600" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-ink/70">Time End</label>
                  <input type="time" value={editForm.time_end}
                    onChange={e => setEditForm(f => ({ ...f, time_end: e.target.value }))}
                    className="w-full rounded-xl border border-ink/15 p-2.5 text-xs font-semibold outline-none focus:border-teal-600" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-ink/70">Pattern Type</label>
                <select value={editForm.pattern_type}
                  onChange={e => setEditForm(f => ({ ...f, pattern_type: e.target.value }))}
                  className="w-full rounded-xl border border-ink/15 p-2.5 text-xs font-bold outline-none focus:border-teal-600">
                  <option value="discussion">Discussion</option>
                  <option value="activity">Activity</option>
                  <option value="quiz">Quiz</option>
                  <option value="no_class">No Class / Holiday</option>
                  <option value="half_day">Half Day</option>
                  <option value="event_only">School Event</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-ink/70">Topic</label>
                <input type="text" value={editForm.topic}
                  onChange={e => setEditForm(f => ({ ...f, topic: e.target.value }))}
                  className="w-full rounded-xl border border-ink/15 p-2.5 text-xs font-semibold outline-none focus:border-teal-600" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-ink/70">Term</label>
                  <input type="text" value={editForm.term}
                    onChange={e => setEditForm(f => ({ ...f, term: e.target.value }))}
                    className="w-full rounded-xl border border-ink/15 p-2.5 text-xs font-semibold outline-none focus:border-teal-600" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-ink/70">Week</label>
                  <input type="number" value={editForm.week}
                    onChange={e => setEditForm(f => ({ ...f, week: parseInt(e.target.value) || 1 }))}
                    className="w-full rounded-xl border border-ink/15 p-2.5 text-xs font-semibold outline-none focus:border-teal-600" />
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button onClick={() => setEditEvent(null)}
                className="rounded-xl px-4 py-2 text-xs font-bold text-ink/60 hover:bg-ink/5">Cancel</button>
              <button onClick={saveEdit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-teal-700 transition">
                <Save size={14} /> Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── ERROR POPUP ───────────────────────────────────────────────────── */}
      {errorMsg && !showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-lift border border-rose-100">
            <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full bg-rose-100 text-rose-600">
              <X size={22} />
            </div>
            <h3 className="font-extrabold text-ink">Operation Cancelled</h3>
            <p className="mt-2 text-xs font-semibold text-ink/65 leading-relaxed">{errorMsg}</p>
            <button onClick={() => setErrorMsg('')}
              className="mt-5 w-full rounded-xl bg-rose-600 py-2.5 text-xs font-extrabold text-white hover:bg-rose-700 transition">
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}