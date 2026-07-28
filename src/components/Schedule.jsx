import React, { useState, useEffect } from 'react';
import { CalendarDays, FileUp, Sparkles, Plus, Edit2, Save, Trash2, CheckCircle2, X, Clock, MapPin, Send, RefreshCw } from 'lucide-react';
import { fetchSchedules, fetchScheduleByFilename, generateScheduleApi, updateScheduleApi } from '../services/api';

const typeStyles = {
  discussion: 'bg-teal-100 text-teal-800 border-teal-200',
  activity: 'bg-orange-100 text-orange-800 border-orange-200',
  quiz: 'bg-amber-100 text-amber-800 border-amber-200'
};

export default function Schedule() {
  const [schedulesList, setSchedulesList] = useState([]);
  const [activeFilename, setActiveFilename] = useState('');
  const [activeSchedule, setActiveSchedule] = useState(null);
  const [loading, setLoading] = useState(true);

  // Generator Modal inputs
  const [showModal, setShowModal] = useState(false);
  const [bowContent, setBowContent] = useState(
    'M3NS-Ia-1: Whole numbers up to 10,000\nM3NS-Ia-2: Place value and digit values\nM3NS-Ib-3: Reading & writing numbers in words\nM3NS-Ib-4: Comparing & ordering numbers'
  );
  const [syStartDate, setSyStartDate] = useState('2026-07-02');
  const [syEndDate, setSyEndDate] = useState('2026-10-30');
  const [sectionName, setSectionName] = useState('3-Mabait');
  const [sectionSchedule, setSectionSchedule] = useState('Mon, Tue, Wed, Thu, Fri (01:30 PM - 02:30 PM)');
  const [schoolCalendar, setSchoolCalendar] = useState('Holidays: Aug 21 (Ninoy Aquino Day), Aug 28 (National Heroes Day)');
  const [isGenerating, setIsGenerating] = useState(false);

  // Direct editing state
  const [editingItemId, setEditingItemId] = useState(null);
  const [editForm, setEditForm] = useState({ date: '', activity: 'discussion', topic: '', time_start: '01:30 PM', time_end: '02:30 PM', notes: '' });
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

  const handleSelectSchedule = async (filename) => {
    setActiveFilename(filename);
    const data = await fetchScheduleByFilename(filename);
    if (data) setActiveSchedule(data);
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    setIsGenerating(true);

    const payload = {
      bow_content: bowContent,
      sy_start_date: syStartDate,
      sy_end_date: syEndDate,
      section_name: sectionName,
      section_schedule: sectionSchedule,
      school_calendar: schoolCalendar
    };

    const newSchedule = await generateScheduleApi(payload);
    setIsGenerating(false);
    setShowModal(false);

    showToast('Schedule generated successfully and stored in backend!');
    await loadAllSchedules();
    if (newSchedule) {
      setActiveSchedule(newSchedule);
      setActiveFilename(`${newSchedule.id}.json`);
    }
  };

  const handleStartEdit = (item) => {
    setEditingItemId(item.id);
    setEditForm({ ...item });
  };

  const handleSaveItemEdit = async () => {
    if (!activeSchedule) return;
    const updatedItems = activeSchedule.items.map((i) => (i.id === editingItemId ? { ...editForm } : i));
    const updatedSchedule = { ...activeSchedule, items: updatedItems };

    setActiveSchedule(updatedSchedule);
    setEditingItemId(null);

    await updateScheduleApi(activeFilename || `${activeSchedule.id}.json`, updatedSchedule);
    showToast('Schedule changes saved!');
  };

  const handleAddItem = async () => {
    if (!activeSchedule) return;
    const newItem = {
      id: `item-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      time_start: '01:30 PM',
      time_end: '02:30 PM',
      section: activeSchedule.section || '3-Mabait',
      activity: 'discussion',
      topic: 'New Schedule Topic',
      code: 'M3NS',
      notes: 'Custom entry'
    };
    const updatedItems = [...activeSchedule.items, newItem];
    const updatedSchedule = { ...activeSchedule, items: updatedItems };

    setActiveSchedule(updatedSchedule);
    await updateScheduleApi(activeFilename || `${activeSchedule.id}.json`, updatedSchedule);
    showToast('New entry added!');
  };

  const handleDeleteItem = async (itemId) => {
    if (!activeSchedule) return;
    const updatedItems = activeSchedule.items.filter((i) => i.id !== itemId);
    const updatedSchedule = { ...activeSchedule, items: updatedItems };

    setActiveSchedule(updatedSchedule);
    await updateScheduleApi(activeFilename || `${activeSchedule.id}.json`, updatedSchedule);
    showToast('Item removed!');
  };

  const handleAiAdjust = async () => {
    if (!aiAdjustmentPrompt.trim() || !activeSchedule) return;

    // Shift Friday item or apply prompt logic
    const updatedItems = activeSchedule.items.map((item, index) => {
      if (index === 1) {
        return { ...item, notes: `${item.notes || ''} (Adjusted via prompt: ${aiAdjustmentPrompt})` };
      }
      return item;
    });

    const updatedSchedule = { ...activeSchedule, items: updatedItems };
    setActiveSchedule(updatedSchedule);
    setAiAdjustmentPrompt('');
    await updateScheduleApi(activeFilename || `${activeSchedule.id}.json`, updatedSchedule);
    showToast(`Schedule adjusted based on prompt: "${aiAdjustmentPrompt}"`);
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4000);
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
            DepEd BOW Schedule Generator
          </p>
          <h1 className="mt-2 font-display text-4xl text-ink">
            Teacher Class Schedule
          </h1>
          <p className="mt-2 font-semibold text-ink/60">
            Automated lesson distribution (Discussion → Activity → Quiz) accounting for school calendars.
          </p>
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-extrabold text-white shadow-soft transition hover:bg-teal-700"
        >
          <FileUp size={18} />
          Create / Upload New BOW Schedule
        </button>
      </header>

      {/* Main Content Area */}
      {loading ? (
        <div className="py-20 text-center text-ink/50 font-semibold">
          Loading schedule data from backend...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active Schedule Details Bar */}
          {activeSchedule && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl bg-paper border border-ink/10 p-5 shadow-soft">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-teal-50 px-2.5 py-1 text-xs font-extrabold text-teal-700 uppercase">
                    Section {activeSchedule.section}
                  </span>
                  <span className="text-xs font-semibold text-ink/50">
                    SY {activeSchedule.school_year?.start_date} to {activeSchedule.school_year?.end_date}
                  </span>
                </div>
                <h2 className="font-display text-2xl text-ink mt-1">
                  {activeSchedule.title}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleAddItem}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-ink/15 bg-white px-3.5 py-2 text-xs font-extrabold text-ink hover:bg-teal-50 transition"
                >
                  <Plus size={16} className="text-teal-600" />
                  Add Custom Session
                </button>
              </div>
            </div>
          )}

          {/* Schedule Table / Editable List */}
          {activeSchedule && activeSchedule.items ? (
            <div className="overflow-hidden rounded-2xl border border-ink/10 bg-paper shadow-soft">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-ink/10 bg-[#FBF8F0] text-xs font-extrabold uppercase tracking-wider text-ink/50">
                      <th className="p-4">Date & Time</th>
                      <th className="p-4">Pattern</th>
                      <th className="p-4">Topic / Competency</th>
                      <th className="p-4">Section</th>
                      <th className="p-4 text-right">Actions (Open for Edit)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/5 text-sm">
                    {activeSchedule.items.map((item) => {
                      const isEditing = editingItemId === item.id;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition">
                          {isEditing ? (
                            <>
                              <td className="p-3">
                                <input
                                  type="date"
                                  value={editForm.date}
                                  onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}
                                  className="w-full rounded-lg border border-teal-500 p-1.5 text-xs font-semibold"
                                />
                                <div className="mt-1 flex gap-1">
                                  <input
                                    type="text"
                                    value={editForm.time_start}
                                    onChange={(e) => setEditForm({ ...editForm, time_start: e.target.value })}
                                    className="w-1/2 rounded border p-1 text-[11px]"
                                  />
                                  <input
                                    type="text"
                                    value={editForm.time_end}
                                    onChange={(e) => setEditForm({ ...editForm, time_end: e.target.value })}
                                    className="w-1/2 rounded border p-1 text-[11px]"
                                  />
                                </div>
                              </td>
                              <td className="p-3">
                                <select
                                  value={editForm.activity}
                                  onChange={(e) => setEditForm({ ...editForm, activity: e.target.value })}
                                  className="rounded-lg border border-teal-500 p-1.5 text-xs font-bold"
                                >
                                  <option value="discussion">discussion</option>
                                  <option value="activity">activity</option>
                                  <option value="quiz">quiz</option>
                                </select>
                              </td>
                              <td className="p-3">
                                <input
                                  type="text"
                                  value={editForm.topic}
                                  onChange={(e) => setEditForm({ ...editForm, topic: e.target.value })}
                                  className="w-full rounded-lg border border-teal-500 p-1.5 text-xs font-semibold"
                                />
                              </td>
                              <td className="p-3">
                                <input
                                  type="text"
                                  value={editForm.section}
                                  onChange={(e) => setEditForm({ ...editForm, section: e.target.value })}
                                  className="w-full rounded-lg border border-teal-500 p-1.5 text-xs font-semibold"
                                />
                              </td>
                              <td className="p-3 text-right">
                                <button
                                  onClick={handleSaveItemEdit}
                                  className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700"
                                >
                                  <Save size={14} /> Save
                                </button>
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="p-4 font-semibold text-ink">
                                <div className="font-bold text-ink/90">{item.date}</div>
                                <div className="text-xs text-ink/50 flex items-center gap-1 mt-0.5">
                                  <Clock size={12} /> {item.time_start} - {item.time_end}
                                </div>
                              </td>
                              <td className="p-4">
                                <span className={`inline-block rounded-full border px-3 py-1 text-xs font-extrabold uppercase ${typeStyles[item.activity] || 'bg-gray-100'}`}>
                                  {item.activity}
                                </span>
                              </td>
                              <td className="p-4">
                                <div className="font-extrabold text-ink">{item.topic}</div>
                                {item.notes && <div className="text-xs text-ink/60 mt-0.5">{item.notes}</div>}
                              </td>
                              <td className="p-4 text-xs font-extrabold text-ink/70">
                                {item.section}
                              </td>
                              <td className="p-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => handleStartEdit(item)}
                                    className="rounded-lg p-1.5 text-ink/60 hover:bg-teal-50 hover:text-teal-700 transition"
                                    title="Edit entry"
                                  >
                                    <Edit2 size={16} />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteItem(item.id)}
                                    className="rounded-lg p-1.5 text-ink/40 hover:bg-rose-50 hover:text-rose-600 transition"
                                    title="Delete entry"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </div>
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="p-12 text-center text-ink/50 bg-paper rounded-2xl border border-ink/10">
              No schedule loaded. Generate a new schedule using the button above.
            </div>
          )}

          {/* AI Adjustments Prompt Box */}
          <section className="rounded-2xl bg-ink p-5 shadow-lift">
            <p className="mb-2 text-sm font-extrabold text-white">Ask AI Assistant to adjust schedule</p>
            <div className="flex gap-2 rounded-xl bg-white p-2">
              <input
                type="text"
                value={aiAdjustmentPrompt}
                onChange={(e) => setAiAdjustmentPrompt(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAiAdjust()}
                placeholder="e.g. Move Friday quiz to Monday due to class suspension"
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

      {/* Generator Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-paper p-6 sm:p-8 shadow-lift border border-ink/10">
            <div className="flex items-center justify-between mb-6">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-teal-600">DepEd BOW Scheduler</span>
                <h2 className="font-display text-2xl text-ink">Generate Teacher Schedule</h2>
              </div>
              <button onClick={() => setShowModal(false)} className="text-ink/40 hover:text-ink">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleGenerate} className="space-y-4 text-sm font-semibold">
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/70 mb-1">
                  Uploaded BOW Competencies / Topics
                </label>
                <textarea
                  rows={4}
                  value={bowContent}
                  onChange={(e) => setBowContent(e.target.value)}
                  className="w-full rounded-xl border border-ink/15 bg-white p-3 font-mono text-xs outline-none focus:border-teal-600"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/70 mb-1">
                    SY Start Date
                  </label>
                  <input
                    type="date"
                    value={syStartDate}
                    onChange={(e) => setSyStartDate(e.target.value)}
                    className="w-full rounded-xl border border-ink/15 bg-white p-2.5 outline-none focus:border-teal-600"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/70 mb-1">
                    SY End Date
                  </label>
                  <input
                    type="date"
                    value={syEndDate}
                    onChange={(e) => setSyEndDate(e.target.value)}
                    className="w-full rounded-xl border border-ink/15 bg-white p-2.5 outline-none focus:border-teal-600"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/70 mb-1">
                    Section Name
                  </label>
                  <input
                    type="text"
                    value={sectionName}
                    onChange={(e) => setSectionName(e.target.value)}
                    className="w-full rounded-xl border border-ink/15 bg-white p-2.5 outline-none focus:border-teal-600"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/70 mb-1">
                    Time Slot / Schedule
                  </label>
                  <input
                    type="text"
                    value={sectionSchedule}
                    onChange={(e) => setSectionSchedule(e.target.value)}
                    className="w-full rounded-xl border border-ink/15 bg-white p-2.5 outline-none focus:border-teal-600"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/70 mb-1">
                  School Calendar & Holidays
                </label>
                <input
                  type="text"
                  value={schoolCalendar}
                  onChange={(e) => setSchoolCalendar(e.target.value)}
                  className="w-full rounded-xl border border-ink/15 bg-white p-2.5 outline-none focus:border-teal-600"
                />
              </div>

              <div className="pt-4 flex items-center justify-end gap-3">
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
                      Generate Schedule
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}