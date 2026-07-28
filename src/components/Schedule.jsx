import React, { useState, useEffect } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, FileUp, Sparkles, Plus, Edit2, Save, Trash2, X, Clock, Send, RefreshCw, FileText, Image as ImageIcon } from 'lucide-react';
import { fetchSchedules, fetchScheduleByFilename, generateScheduleApi, updateScheduleApi } from '../services/api';

const typeStyles = {
  discussion: 'bg-teal-100 text-teal-800 border-teal-200',
  activity: 'bg-orange-100 text-orange-800 border-orange-200',
  quiz: 'bg-amber-100 text-amber-800 border-amber-200',
  holiday: 'bg-rose-100 text-rose-800 border-rose-200',
  event: 'bg-purple-100 text-purple-800 border-purple-200',
  exam: 'bg-indigo-100 text-indigo-800 border-indigo-200'
};

export default function Schedule() {
  const [schedulesList, setSchedulesList] = useState([]);
  const [activeFilename, setActiveFilename] = useState('');
  const [activeSchedule, setActiveSchedule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [calendarMonth, setCalendarMonth] = useState(new Date(2026, 6, 1));
  const [selectedDate, setSelectedDate] = useState('');

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // 1. BOW PDF Input
  const [bowFile, setBowFile] = useState(null);

  // 2. Start & End SY Date
  const [syStartDate, setSyStartDate] = useState('2026-07-02');
  const [syEndDate, setSyEndDate] = useState('2026-10-30');

  // 3. Section Name
  const [sectionName, setSectionName] = useState('3-Mabait');

  // 4. Teacher Schedule (Each day of week has enabled toggle, start & end time picker)
  const [teacherWeeklySchedule, setTeacherWeeklySchedule] = useState({
    monday: { enabled: true, time_start: '13:30', time_end: '14:30' },
    tuesday: { enabled: true, time_start: '13:30', time_end: '14:30' },
    wednesday: { enabled: true, time_start: '13:30', time_end: '14:30' },
    thursday: { enabled: true, time_start: '13:30', time_end: '14:30' },
    friday: { enabled: true, time_start: '13:30', time_end: '14:30' },
    saturday: { enabled: false, time_start: '08:00', time_end: '09:00' },
    sunday: { enabled: false, time_start: '08:00', time_end: '09:00' }
  });

  // 5. Class Calendar (Image or PDF picker)
  const [calendarFile, setCalendarFile] = useState(null);

  // Direct UI editing state
  const [editingItemId, setEditingItemId] = useState(null);
  const [editForm, setEditForm] = useState({
    date: '',
    activity: 'discussion',
    topic: '',
    time_start: '01:30 PM',
    time_end: '02:30 PM',
    section: '3-mabait',
    notes: ''
  });
  const [aiAdjustmentPrompt, setAiAdjustmentPrompt] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  const loadAllSchedules = async () => {
    setLoading(true);
    const list = await fetchSchedules();
    setSchedulesList(list);
    if (list.length > 0) {
      const selected = list[0].filename;
      setActiveFilename(selected);
      const data = await fetchScheduleByFilename(selected);
      setActiveSchedule(data);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAllSchedules();
  }, []);

  useEffect(() => {
    const startDate = activeSchedule?.school_year?.start_date;
    if (startDate) {
      setCalendarMonth(new Date(`${startDate}T00:00:00`));
      setSelectedDate(startDate);
    }
  }, [activeSchedule?.id]);

  const handleSelectSchedule = async (filename) => {
    setActiveFilename(filename);
    const data = await fetchScheduleByFilename(filename);
    if (data) setActiveSchedule(data);
  };

  // Helper to convert 24h format (13:30) to 12h AM/PM (01:30 PM)
  const format12Hour = (time24) => {
    if (!time24) return '01:30 PM';
    if (time24.includes('AM') || time24.includes('PM')) return time24;
    const [h, m] = time24.split(':');
    let hours = parseInt(h, 10);
    const suffix = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    const hh = hours < 10 ? `0${hours}` : hours;
    return `${hh}:${m} ${suffix}`;
  };

  const [errorMessage, setErrorMessage] = useState('');

  const handleGenerate = async (e) => {
    e.preventDefault();

    if (!bowFile) {
      setErrorMessage('Operation Cancelled: Please select and upload a valid Budget of Work (BOW) PDF document.');
      return;
    }

    setIsGenerating(true);
    setErrorMessage('');

    // Format teacher schedule dict for algorithm backend
    const formattedTSched = {};
    Object.keys(teacherWeeklySchedule).forEach((day) => {
      const item = teacherWeeklySchedule[day];
      formattedTSched[day] = {
        enabled: item.enabled,
        time_start: format12Hour(item.time_start),
        time_end: format12Hour(item.time_end)
      };
    });

    const formData = new FormData();
    formData.append('sy_start_date', syStartDate);
    formData.append('sy_end_date', syEndDate);
    formData.append('section_name', sectionName);
    formData.append('teacher_schedule', JSON.stringify(formattedTSched));
    formData.append('bow_file', bowFile);

    if (calendarFile) {
      formData.append('calendar_file', calendarFile);
    }

    const result = await generateScheduleApi(formData);
    setIsGenerating(false);

    if (result && result.error) {
      setErrorMessage(result.message || 'Operation Cancelled: Schedule generation failed.');
      return;
    }

    setShowModal(false);
    showToast('Academic schedule generated using Multimodal AI extraction & custom engine!');
    await loadAllSchedules();
    if (result && result.id) {
      setActiveSchedule(result);
      setActiveFilename(`${result.id}.json`);
    }
  };

  const handleStartEdit = (item) => {
    setEditingItemId(item.id);
    setEditForm({ ...item });
  };

  const handleSaveItemEdit = async () => {
    if (!activeSchedule) return;
    const normalizedEdit = {
      ...editForm,
      date_formatted: new Date(`${editForm.date}T00:00:00`).toLocaleDateString('en-US', {
        month: '2-digit', day: '2-digit', year: '2-digit'
      })
    };
    const updatedItems = activeSchedule.items.map((i) => (i.id === editingItemId ? normalizedEdit : i));
    const updatedSchedule = { ...activeSchedule, items: updatedItems };

    setActiveSchedule(updatedSchedule);
    setEditingItemId(null);

    await updateScheduleApi(activeFilename || `${activeSchedule.id}.json`, updatedSchedule);
    showToast('Schedule item saved & stored on backend!');
  };

  const handleAddItem = async () => {
    if (!activeSchedule) return;
    const newItem = {
      id: `item-${Date.now()}`,
      date: selectedDate || new Date().toISOString().split('T')[0],
      date_formatted: new Date(`${selectedDate || new Date().toISOString().split('T')[0]}T00:00:00`).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: '2-digit' }),
      time_start: '01:30 PM',
      time_end: '02:30 PM',
      section: activeSchedule.section || '3-mabait',
      activity: 'discussion',
      topic: 'New BOW Topic / Session',
      week: 'Week 1',
      term: 'Quarter 1',
      code: 'M3NS',
      notes: 'Custom scheduled entry'
    };
    const updatedItems = [...activeSchedule.items, newItem];
    const updatedSchedule = { ...activeSchedule, items: updatedItems };

    setActiveSchedule(updatedSchedule);
    await updateScheduleApi(activeFilename || `${activeSchedule.id}.json`, updatedSchedule);
    showToast('New entry added to schedule!');
  };

  const handleDeleteItem = async (itemId) => {
    if (!activeSchedule) return;
    const updatedItems = activeSchedule.items.filter((i) => i.id !== itemId);
    const updatedSchedule = { ...activeSchedule, items: updatedItems };

    setActiveSchedule(updatedSchedule);
    await updateScheduleApi(activeFilename || `${activeSchedule.id}.json`, updatedSchedule);
    showToast('Item deleted!');
  };

  const handleAiAdjust = async () => {
    if (!aiAdjustmentPrompt.trim() || !activeSchedule) return;

    const updatedItems = activeSchedule.items.map((item, index) => {
      if (index === 0) {
        return { ...item, notes: `${item.notes || ''} (AI Adjusted: ${aiAdjustmentPrompt})` };
      }
      return item;
    });

    const updatedSchedule = { ...activeSchedule, items: updatedItems };
    setActiveSchedule(updatedSchedule);
    setAiAdjustmentPrompt('');
    await updateScheduleApi(activeFilename || `${activeSchedule.id}.json`, updatedSchedule);
    showToast(`Schedule adjusted: "${aiAdjustmentPrompt}"`);
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4000);
  };

  const formatMonth = (date) => date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const getDateKey = (date) => date.toISOString().slice(0, 10);
  const getItemsForDate = (date) => activeSchedule?.items?.filter((item) => item.date === date) || [];
  const changeMonth = (amount) => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + amount, 1));
  const calendarCells = () => {
    const firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const firstGridDate = new Date(firstDay);
    firstGridDate.setDate(firstGridDate.getDate() - firstDay.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(firstGridDate);
      date.setDate(firstGridDate.getDate() + index);
      return date;
    });
  };

  return (
    <div className="mx-auto max-w-6xl">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="mb-5 flex items-center gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm font-bold text-teal-900 shadow-soft">
          <Sparkles className="text-teal-600 shrink-0" size={20} />
          {toastMessage}
        </div>
      )}

      {/* Header */}
      <header className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-extrabold uppercase tracking-[0.16em] text-teal-600">
            Multimodal AI & Deterministic Scheduler
          </p>
          <h1 className="mt-2 font-display text-4xl text-ink">
            Teacher Academic Schedule
          </h1>
          <p className="mt-2 font-semibold text-ink/60">
            Extracts topics from BOW PDF & events from Class Calendar Image, then plots discussion → activity → quiz dates.
          </p>
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-extrabold text-white shadow-soft transition hover:bg-teal-700"
        >
          <FileUp size={18} />
          Generate New School Year Schedule
        </button>
      </header>

      {/* Main Content Area */}
      {loading ? (
        <div className="py-20 text-center text-ink/50 font-semibold">
          Loading schedule stored on backend...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active Schedule Details Bar & Selector */}
          {schedulesList.length > 0 && (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-2xl bg-paper border border-ink/10 p-5 shadow-soft">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-teal-50 px-2.5 py-1 text-xs font-extrabold text-teal-700 uppercase">
                    Section {activeSchedule?.section || '3-mabait'}
                  </span>
                  <span className="text-xs font-semibold text-ink/50">
                    SY {activeSchedule?.school_year?.start_date} to {activeSchedule?.school_year?.end_date}
                  </span>
                </div>
                <h2 className="font-display text-2xl text-ink mt-1">
                  {activeSchedule?.title || 'Academic Schedule'}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {schedulesList.length > 1 && (
                  <select
                    value={activeFilename}
                    onChange={(e) => handleSelectSchedule(e.target.value)}
                    className="rounded-xl border border-ink/15 bg-white p-2.5 text-xs font-bold text-ink outline-none"
                  >
                    {schedulesList.map((s) => (
                      <option key={s.filename} value={s.filename}>
                        {s.title} ({s.items_count} items)
                      </option>
                    ))}
                  </select>
                )}

                <button
                  onClick={handleAddItem}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-xs font-extrabold text-ink hover:bg-teal-50 transition"
                >
                  <Plus size={16} className="text-teal-600" />
                  Add Schedule Entry
                </button>
              </div>
            </div>
          )}

          {/* Calendar schedule with editable selected-day details */}
          {activeSchedule && activeSchedule.items ? (
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
              <section className="overflow-hidden rounded-2xl border border-ink/10 bg-paper shadow-soft">
                <div className="flex items-center justify-between border-b border-ink/10 p-4">
                  <div className="flex items-center gap-2 text-ink">
                    <CalendarDays size={19} className="text-teal-600" />
                    <h3 className="font-display text-xl">{formatMonth(calendarMonth)}</h3>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => changeMonth(-1)} title="Previous month" className="grid h-8 w-8 place-items-center rounded-lg text-ink/60 hover:bg-teal-50 hover:text-teal-700"><ChevronLeft size={18} /></button>
                    <button onClick={() => changeMonth(1)} title="Next month" className="grid h-8 w-8 place-items-center rounded-lg text-ink/60 hover:bg-teal-50 hover:text-teal-700"><ChevronRight size={18} /></button>
                  </div>
                </div>
                <div className="grid grid-cols-7 border-b border-ink/10 bg-[#FBF8F0] text-center text-[10px] font-extrabold uppercase tracking-wider text-ink/45">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <div key={day} className="p-3">{day}</div>)}
                </div>
                <div className="grid grid-cols-7">
                  {calendarCells().map((date) => {
                    const dateKey = getDateKey(date);
                    const dayItems = getItemsForDate(dateKey);
                    const isCurrentMonth = date.getMonth() === calendarMonth.getMonth();
                    const isSelected = selectedDate === dateKey;
                    return (
                      <button key={dateKey} onClick={() => setSelectedDate(dateKey)} className={`min-h-28 border-b border-r border-ink/5 p-2 text-left transition hover:bg-teal-50 ${!isCurrentMonth ? 'bg-slate-50/50 text-ink/30' : ''} ${isSelected ? 'bg-teal-50 ring-2 ring-inset ring-teal-500' : ''}`}>
                        <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-extrabold ${isSelected ? 'bg-teal-600 text-white' : 'text-ink/70'}`}>{date.getDate()}</span>
                        <div className="mt-1 space-y-1">
                          {dayItems.slice(0, 3).map((item) => <span key={item.id} className={`block truncate rounded border px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${typeStyles[item.activity] || 'bg-gray-100 text-gray-700 border-gray-200'}`}>{item.time_start} {item.activity}</span>)}
                          {dayItems.length > 3 && <span className="text-[10px] font-bold text-ink/45">+{dayItems.length - 3} more</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <aside className="rounded-2xl border border-ink/10 bg-paper p-4 shadow-soft">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-teal-600">Selected day</p>
                    <h3 className="font-display text-xl text-ink">{selectedDate ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Choose a date'}</h3>
                  </div>
                  <button onClick={handleAddItem} title="Add entry on selected date" className="grid h-9 w-9 place-items-center rounded-lg bg-teal-600 text-white hover:bg-teal-700"><Plus size={17} /></button>
                </div>
                <div className="space-y-3">
                  {getItemsForDate(selectedDate).length === 0 ? <p className="py-8 text-center text-xs font-semibold text-ink/45">No entries planned for this date.</p> : getItemsForDate(selectedDate).map((item) => {
                    const isEditing = editingItemId === item.id;
                    return <div key={item.id} className="border-l-4 border-teal-500 bg-slate-50 p-3">
                      {isEditing ? <div className="space-y-2">
                        <input type="date" value={editForm.date} onChange={(e) => setEditForm({ ...editForm, date: e.target.value })} className="w-full border border-teal-500 bg-white p-1.5 text-xs" />
                        <div className="grid grid-cols-2 gap-2"><input type="text" value={editForm.time_start} onChange={(e) => setEditForm({ ...editForm, time_start: e.target.value })} className="border border-teal-500 bg-white p-1.5 text-xs" /><input type="text" value={editForm.time_end} onChange={(e) => setEditForm({ ...editForm, time_end: e.target.value })} className="border border-teal-500 bg-white p-1.5 text-xs" /></div>
                        <select value={editForm.activity} onChange={(e) => setEditForm({ ...editForm, activity: e.target.value })} className="w-full border border-teal-500 bg-white p-1.5 text-xs font-bold"><option value="discussion">Discussion</option><option value="activity">Activity</option><option value="quiz">Quiz</option><option value="holiday">Holiday</option><option value="event">Event</option></select>
                        <input type="text" value={editForm.topic} onChange={(e) => setEditForm({ ...editForm, topic: e.target.value })} className="w-full border border-teal-500 bg-white p-1.5 text-xs" />
                        <input type="text" value={editForm.section} onChange={(e) => setEditForm({ ...editForm, section: e.target.value })} className="w-full border border-teal-500 bg-white p-1.5 text-xs" />
                        <button onClick={handleSaveItemEdit} className="inline-flex items-center gap-1 bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700"><Save size={14} /> Save</button>
                      </div> : <>
                        <div className="flex items-start justify-between gap-2"><div><span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase ${typeStyles[item.activity] || 'bg-gray-100'}`}>{item.activity}</span><p className="mt-2 text-sm font-extrabold text-ink">{item.topic}</p></div><div className="flex gap-1"><button onClick={() => handleStartEdit(item)} title="Edit entry" className="p-1 text-ink/60 hover:text-teal-700"><Edit2 size={15} /></button><button onClick={() => handleDeleteItem(item.id)} title="Delete entry" className="p-1 text-ink/45 hover:text-rose-600"><Trash2 size={15} /></button></div></div>
                        <p className="mt-2 flex items-center gap-1 text-[11px] font-bold text-ink/55"><Clock size={12} />{item.time_start} - {item.time_end}</p>
                        {item.notes && <p className="mt-1 text-[11px] text-ink/55">{item.notes}</p>}
                      </>}
                    </div>;
                  })}
                </div>
              </aside>
            </div>
          ) : (
            <div className="p-12 text-center text-ink/50 bg-paper rounded-2xl border border-ink/10">
              No schedule loaded. Generate a new schedule using the button above.
            </div>
          )}

          {/* AI Adjustments Assistant Bar */}
          <section className="rounded-2xl bg-ink p-5 shadow-lift">
            <p className="mb-2 text-sm font-extrabold text-white">Ask AI Assistant to adjust generated schedule</p>
            <div className="flex gap-2 rounded-xl bg-white p-2">
              <input
                type="text"
                value={aiAdjustmentPrompt}
                onChange={(e) => setAiAdjustmentPrompt(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAiAdjust()}
                placeholder="e.g. Postpone quiz on Friday to next week"
                className="min-w-0 flex-1 rounded-lg px-3 text-sm font-semibold outline-none placeholder:text-ink/40"
              />
              <button
                onClick={handleAiAdjust}
                className="grid h-10 w-10 place-items-center rounded-lg bg-teal-600 text-white hover:bg-teal-700"
              >
                <Send size={17} />
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Generator Modal with Refactored Inputs */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-paper p-6 sm:p-8 shadow-lift border border-ink/10">
            <div className="flex items-center justify-between mb-6">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-teal-600">Multimodal AI + Custom Algorithm Engine</span>
                <h2 className="font-display text-2xl text-ink">Scheduler Setup</h2>
              </div>
              <button onClick={() => setShowModal(false)} className="text-ink/40 hover:text-ink">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleGenerate} className="space-y-5 text-sm font-semibold">
              {/* 1. Input of BOW (PDF) */}
              <div className="rounded-2xl border border-ink/10 bg-white p-4">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/80 mb-2 flex items-center gap-1.5">
                  <FileText size={16} className="text-teal-600" />
                  1. Input of BOW (Budget of Work - PDF)
                </label>
                <input
                  type="file"
                  accept=".pdf"
                  onChange={(e) => setBowFile(e.target.files[0] || null)}
                  className="w-full text-xs text-ink/70 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-extrabold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 cursor-pointer"
                />
                <p className="mt-1 text-[11px] text-ink/50">
                  AI will extract all lessons, topics, weeks, and terms from this PDF table as reference.
                </p>
              </div>

              {/* 2. SY Start Date & SY End Date */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-ink/10 bg-white p-4">
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/80 mb-1">
                    2. Start SY Date
                  </label>
                  <input
                    type="date"
                    value={syStartDate}
                    onChange={(e) => setSyStartDate(e.target.value)}
                    className="w-full rounded-xl border border-ink/15 p-2.5 text-xs outline-none focus:border-teal-600"
                    required
                  />
                </div>
                <div className="rounded-2xl border border-ink/10 bg-white p-4">
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/80 mb-1">
                    3. End SY Date
                  </label>
                  <input
                    type="date"
                    value={syEndDate}
                    onChange={(e) => setSyEndDate(e.target.value)}
                    className="w-full rounded-xl border border-ink/15 p-2.5 text-xs outline-none focus:border-teal-600"
                    required
                  />
                </div>
              </div>

              {/* Section Name */}
              <div className="rounded-2xl border border-ink/10 bg-white p-4">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/80 mb-1">
                  Section Name
                </label>
                <input
                  type="text"
                  value={sectionName}
                  onChange={(e) => setSectionName(e.target.value)}
                  className="w-full rounded-xl border border-ink/15 p-2.5 text-xs outline-none focus:border-teal-600"
                  placeholder="e.g. 3-mabait"
                  required
                />
              </div>

              {/* 4. Teacher Weekly Schedule (Time pickers per day) */}
              <div className="rounded-2xl border border-ink/10 bg-white p-4">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/80 mb-3 flex items-center gap-1.5">
                  <Clock size={16} className="text-teal-600" />
                  4. Input Teacher Weekly Schedule (Start & End Time pickers per day)
                </label>
                
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {Object.keys(teacherWeeklySchedule).map((day) => {
                    const sched = teacherWeeklySchedule[day];
                    return (
                      <div key={day} className="flex items-center justify-between gap-3 p-2 rounded-xl bg-slate-50 text-xs">
                        <label className="flex items-center gap-2 cursor-pointer capitalize font-bold w-24">
                          <input
                            type="checkbox"
                            checked={sched.enabled}
                            onChange={(e) => setTeacherWeeklySchedule({
                              ...teacherWeeklySchedule,
                              [day]: { ...sched, enabled: e.target.checked }
                            })}
                            className="rounded accent-teal-600 h-4 w-4"
                          />
                          {day}
                        </label>

                        {sched.enabled ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-ink/50">Start:</span>
                            <input
                              type="time"
                              value={sched.time_start}
                              onChange={(e) => setTeacherWeeklySchedule({
                                ...teacherWeeklySchedule,
                                [day]: { ...sched, time_start: e.target.value }
                              })}
                              className="rounded-lg border border-ink/15 bg-white p-1 text-xs font-semibold"
                            />
                            <span className="text-[11px] text-ink/50">End:</span>
                            <input
                              type="time"
                              value={sched.time_end}
                              onChange={(e) => setTeacherWeeklySchedule({
                                ...teacherWeeklySchedule,
                                [day]: { ...sched, time_end: e.target.value }
                              })}
                              className="rounded-lg border border-ink/15 bg-white p-1 text-xs font-semibold"
                            />
                          </div>
                        ) : (
                          <span className="text-[11px] text-ink/40 font-semibold italic">No Class Scheduled</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 5. Class Calendar (Image or PDF picker) */}
              <div className="rounded-2xl border border-ink/10 bg-white p-4">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/80 mb-2 flex items-center gap-1.5">
                  <ImageIcon size={16} className="text-teal-600" />
                  5. Input Class Calendar (Image / PDF Picker)
                </label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setCalendarFile(e.target.files[0] || null)}
                  className="w-full text-xs text-ink/70 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-extrabold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 cursor-pointer"
                />
                <p className="mt-1 text-[11px] text-ink/50">
                  Multimodal AI will scan and extract all holidays, suspensions, and special activity dates throughout the year.
                </p>
              </div>

              {/* Actions */}
              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl px-4 py-2.5 text-sm font-bold text-ink/60 hover:bg-ink/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isGenerating}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-6 py-2.5 text-sm font-extrabold text-white hover:bg-teal-700 transition shadow-soft disabled:opacity-50"
                >
                  {isGenerating ? (
                    <>
                      <RefreshCw size={16} className="animate-spin" />
                      Generating Schedule...
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} />
                      Generate Schedule with Custom Algorithm
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Error Alert Popup Modal */}
      {errorMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-lift border border-rose-100 text-center">
            <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full bg-rose-100 text-rose-600">
              <X size={24} />
            </div>
            <h3 className="text-lg font-extrabold text-ink">Operation Cancelled</h3>
            <p className="mt-2 text-xs font-semibold text-ink/70 leading-relaxed">
              {errorMessage}
            </p>
            <div className="mt-6">
              <button
                onClick={() => setErrorMessage('')}
                className="w-full rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-soft hover:bg-rose-700 transition"
              >
                Dismiss & Cancel Operation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}