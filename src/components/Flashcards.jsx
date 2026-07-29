import React, { useState, useEffect } from 'react';
import { Sparkles, Play, FileText, CheckSquare, Square, Layers, Search, RefreshCw, Filter, ListChecks, Trash2 } from 'lucide-react';
import { fetchFlashcards, fetchFlashcardDeckByFilename, generateFlashcardsApi, fetchIngestedMaterialsApi, deleteFlashcardDeckApi } from '../services/api';
import PresentationViewer from './PresentationViewer';
import ConfirmDialog from './ConfirmDialog';

// DepEd BOW Checklist Items for Quick Selection (Fallback)
const fallbackBowChecklist = [
  { id: 'mat-1', code: 'M3NS-Ia-1', title: 'Whole numbers up to 10,000 & Place Value' },
  { id: 'mat-2', code: 'M3NS-Ib-3', title: 'Reading & writing numbers in symbols & words' },
  { id: 'mat-3', code: 'M3NS-Ic-5', title: 'Rounding numbers to nearest tens & hundreds' },
  { id: 'mat-4', code: 'M3NS-Id-7', title: 'Comparing and ordering 4-digit numbers' },
  { id: 'eng-1', code: 'EN3G-Ia-1', title: 'Nouns: Proper and Common Nouns' },
  { id: 'eng-2', code: 'EN3V-Ib-2', title: 'Synonyms and Antonyms in Context' },
  { id: 'sci-1', code: 'S3MT-Ia-1', title: 'States of Matter: Solid, Liquid, Gas' }
];

export default function Flashcards({ pendingDeckFilename, onDeckOpened }) {
  const [fileList, setFileList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeDeck, setActiveDeck] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('All');
  const [isSelectingDecks, setIsSelectingDecks] = useState(false);
  const [selectedDeckFilenames, setSelectedDeckFilenames] = useState([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeletingDecks, setIsDeletingDecks] = useState(false);
  
  const [availableMaterials, setAvailableMaterials] = useState(fallbackBowChecklist);

  // Generator modal state
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [customTopic, setCustomTopic] = useState('');
  const [selectedMaterials, setSelectedMaterials] = useState([]);
  const [subject, setSubject] = useState('Mathematics');
  const [gradeLevel, setGradeLevel] = useState('Grade 3');
  const [duration, setDuration] = useState(15);
  const [isGenerating, setIsGenerating] = useState(false);

  // Load available files and materials on mount
  const loadFiles = async () => {
    setLoading(true);
    const [data, ingested] = await Promise.all([
      fetchFlashcards(),
      fetchIngestedMaterialsApi()
    ]);
    setFileList(data);
    
    if (ingested && ingested.length > 0) {
      // Map ingested materials to match the checklist format
      const dynamicMaterials = ingested.map((mat, idx) => ({
        id: `ingested-${idx}`,
        code: 'CUSTOM',
        title: mat.source || mat.title || 'Untitled Material'
      }));
      setAvailableMaterials([...dynamicMaterials, ...fallbackBowChecklist]);
    } else {
      setAvailableMaterials(fallbackBowChecklist);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadFiles();
  }, []);

  // Reactively open a deck when Chat navigates us here with a filename
  useEffect(() => {
    if (!pendingDeckFilename) return;
    loadFiles().then(() => {
      fetchFlashcardDeckByFilename(pendingDeckFilename).then((deck) => {
        if (deck) setActiveDeck({ ...deck, filename: pendingDeckFilename });
        if (onDeckOpened) onDeckOpened();
      });
    });
  }, [pendingDeckFilename]);

  const handleOpenDeck = async (filename) => {
    const deck = await fetchFlashcardDeckByFilename(filename);
    if (deck) {
      setActiveDeck({ ...deck, filename });
    }
  };

  const toggleDeckSelection = (filename) => {
    setSelectedDeckFilenames((current) => (
      current.includes(filename)
        ? current.filter((selectedFilename) => selectedFilename !== filename)
        : [...current, filename]
    ));
  };

  const toggleDeckSelectionMode = () => {
    setIsSelectingDecks((current) => !current);
    setSelectedDeckFilenames([]);
  };

  const handleDeleteSelectedDecks = async () => {
    if (selectedDeckFilenames.length === 0) return;
    setIsDeletingDecks(true);
    const results = await Promise.all(selectedDeckFilenames.map(deleteFlashcardDeckApi));
    setIsDeletingDecks(false);
    const failedResult = results.find((result) => result?.error);
    if (failedResult) {
      alert(failedResult.message);
      return;
    }
    setSelectedDeckFilenames([]);
    setIsSelectingDecks(false);
    setShowDeleteConfirm(false);
    await loadFiles();
  };

  const handleDeleteSingleDeck = (e, filename) => {
    e.stopPropagation();
    setSelectedDeckFilenames([filename]);
    setShowDeleteConfirm(true);
  };

  const toggleMaterialSelect = (title) => {
    setSelectedMaterials((prev) =>
      prev.includes(title) ? prev.filter((item) => item !== title) : [...prev, title]
    );
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!customTopic.trim() && selectedMaterials.length === 0) {
      alert('Please enter a topic prompt or select at least one material from the checklist.');
      return;
    }

    setIsGenerating(true);
    const payload = {
      topic: customTopic.trim() || null,
      selected_materials: selectedMaterials,
      subject: subject,
      grade_level: gradeLevel,
      duration: parseInt(duration, 10)
    };

    const newDeck = await generateFlashcardsApi(payload);
    setIsGenerating(false);
    setShowGenerateModal(false);
    
    // Refresh files and immediately launch presentation mode
    await loadFiles();
    if (newDeck) {
      setActiveDeck({ ...newDeck, filename: `${newDeck.id}.json` });
    }
  };

  const filteredFiles = fileList.filter((f) => {
    const matchesSearch = f.title.toLowerCase().includes(searchQuery.toLowerCase()) || f.subject.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSubject = subjectFilter === 'All' || f.subject.toLowerCase() === subjectFilter.toLowerCase();
    return matchesSearch && matchesSubject;
  });

  return (
    <div className="mx-auto max-w-6xl">
      {/* Header */}
      <header className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-extrabold uppercase tracking-[0.16em] text-teal-600">
            Interactive Presentation Materials
          </p>
          <h1 className="mt-2 font-display text-4xl text-ink">
            Flashcard Slide Decks
          </h1>
          <p className="mt-2 font-semibold text-ink/60">
            Lightweight, slide-by-slide learning decks generated directly from DepEd materials.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadFiles}
            className="grid h-11 w-11 place-items-center rounded-xl border border-ink/10 bg-paper text-ink hover:bg-teal-50 transition shadow-soft"
            title="Refresh list"
          >
            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            onClick={() => setShowGenerateModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-sun px-5 py-3 text-sm font-extrabold text-ink transition hover:bg-[#F7CA60] shadow-soft"
          >
            <Sparkles size={18} />
            Generate New Deck
          </button>
        </div>
      </header>

      {/* Filter & Search Bar */}
      <section className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/40" size={18} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search deck title or topic..."
            className="w-full rounded-xl border border-ink/10 bg-paper py-2.5 pl-10 pr-4 text-sm font-semibold text-ink outline-none placeholder:text-ink/40 shadow-soft focus:border-teal-500"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          <Filter size={16} className="text-ink/40 hidden sm:inline" />
          {['All', 'Mathematics', 'English', 'Science'].map((subj) => (
            <button
              key={subj}
              onClick={() => setSubjectFilter(subj)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition ${
                subjectFilter === subj
                  ? 'bg-teal-600 text-white'
                  : 'bg-paper border border-ink/10 text-ink/70 hover:bg-teal-50'
              }`}
            >
              {subj}
            </button>
          ))}
        </div>
      </section>

      {filteredFiles.length > 0 && (
        <section className="mb-5 flex flex-wrap items-center gap-3 border-b border-ink/10 pb-5">
          <button
            onClick={toggleDeckSelectionMode}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-extrabold transition ${
              isSelectingDecks
                ? 'border-teal-600 bg-teal-50 text-teal-800'
                : 'border-ink/10 bg-paper text-ink/70 hover:bg-teal-50'
            }`}
          >
            <ListChecks size={17} />
            {isSelectingDecks ? 'Cancel Selection' : 'Select Decks'}
          </button>

          {isSelectingDecks && (
            <>
              <button
                onClick={() => setSelectedDeckFilenames(
                  selectedDeckFilenames.length === filteredFiles.length ? [] : filteredFiles.map((file) => file.filename)
                )}
                className="text-sm font-extrabold text-teal-700 hover:text-teal-900"
              >
                {selectedDeckFilenames.length === filteredFiles.length ? 'Clear All' : 'Select All'}
              </button>
              <button
                onClick={() => setShowDeleteConfirm(true)}
                disabled={selectedDeckFilenames.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Trash2 size={17} />
                Delete Selected ({selectedDeckFilenames.length})
              </button>
            </>
          )}
        </section>
      )}

      {/* File List Grid */}
      {loading ? (
        <div className="py-20 text-center text-ink/50 font-semibold">
          Loading learning material files from backend...
        </div>
      ) : filteredFiles.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-ink/15 bg-paper/50 p-12 text-center">
          <Layers className="mx-auto text-ink/30 mb-3" size={40} />
          <h3 className="font-display text-xl">No materials found</h3>
          <p className="mt-1 text-sm font-semibold text-ink/50">
            Generate your first slide deck using the button above.
          </p>
        </div>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredFiles.map((file) => (
            <article
              key={file.filename}
              onClick={() => isSelectingDecks ? toggleDeckSelection(file.filename) : handleOpenDeck(file.filename)}
              className={`group cursor-pointer flex flex-col justify-between rounded-2xl border bg-paper p-6 shadow-soft transition-all duration-200 ${
                selectedDeckFilenames.includes(file.filename)
                  ? 'border-teal-600 ring-2 ring-teal-200'
                  : 'border-ink/10 hover:border-teal-500 hover:shadow-lift'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-teal-50 px-2.5 py-1 text-[11px] font-extrabold text-teal-700 uppercase tracking-wider">
                      {file.subject}
                    </span>
                    <span className="text-xs font-bold text-ink/40">
                      {file.grade}
                    </span>
                  </div>
                  {!isSelectingDecks && (
                    <button
                      onClick={(e) => handleDeleteSingleDeck(e, file.filename)}
                      className="text-ink/30 hover:text-red-500 transition-colors p-1 rounded-md hover:bg-red-50"
                      title="Delete deck"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>

                {isSelectingDecks && (
                  <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-700">
                    {selectedDeckFilenames.includes(file.filename) ? <CheckSquare size={16} /> : <Square size={16} />}
                    {selectedDeckFilenames.includes(file.filename) ? 'Selected' : 'Select deck'}
                  </div>
                )}

                <h3 className="mt-4 font-display text-xl text-ink group-hover:text-teal-700 transition">
                  {file.title}
                </h3>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-ink/5 pt-4">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-ink/60">
                  <FileText size={15} className="text-teal-600" />
                  {file.slides_count} slides
                </span>

                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-teal-600 group-hover:translate-x-0.5 transition">
                  <Play size={14} className="fill-teal-600" />
                  {isSelectingDecks ? 'Select Deck' : 'Start Deck'}
                </span>
              </div>
            </article>
          ))}
        </section>
      )}

      {/* Generate Material Modal */}
      {showGenerateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-paper p-6 sm:p-8 shadow-lift border border-ink/10">
            <div className="flex items-center justify-between mb-6">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-teal-600">AI Slide Deck Generator</span>
                <h2 className="font-display text-2xl text-ink">Create Flashcard Deck</h2>
              </div>
              <button
                onClick={() => setShowGenerateModal(false)}
                className="rounded-lg p-1.5 text-ink/40 hover:bg-ink/5 hover:text-ink"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleGenerate} className="space-y-5">
              {/* Subject & Teaching Style */}
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/70 mb-2">
                  Subject & Teaching Style
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    ['Mathematics', 'Problem Solving'],
                    ['English', 'Reading & Context'],
                    ['Science', 'Concepts & Diagrams']
                  ].map(([subjName, styleLabel]) => (
                    <button
                      type="button"
                      key={subjName}
                      onClick={() => setSubject(subjName)}
                      className={`rounded-xl p-3 text-left border transition ${
                        subject === subjName
                          ? 'border-teal-600 bg-teal-50 text-teal-900 font-extrabold'
                          : 'border-ink/10 bg-white text-ink/70 font-semibold hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-sm">{subjName}</div>
                      <div className="text-[10px] text-ink/50 mt-0.5">{styleLabel}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Presentation Pacing */}
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/70 mb-2">
                  Duration (Minutes)
                </label>
                <input
                  type="number"
                  min="5"
                  max="120"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  placeholder="e.g. 15"
                  className="w-full rounded-xl border border-ink/15 bg-white px-4 py-2.5 text-sm font-semibold outline-none focus:border-teal-600"
                />
              </div>

              {/* Direct Topic Prompt */}
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/70 mb-2">
                  Direct Topic Prompt (Option 1)
                </label>
                <input
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder="e.g. Pythagorean Theorem, Fractions, Nouns"
                  className="w-full rounded-xl border border-ink/15 bg-white px-4 py-2.5 text-sm font-semibold outline-none focus:border-teal-600"
                />
              </div>

              {/* Checklist Selection */}
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-ink/70 mb-2">
                  Or Select Materials from BOW Checklist (Option 2)
                </label>
                <div className="space-y-2 max-h-48 overflow-y-auto rounded-xl border border-ink/10 bg-white p-3">
                  {availableMaterials.map((item) => {
                    const isSelected = selectedMaterials.includes(item.title);
                    return (
                      <div
                        key={item.id}
                        onClick={() => toggleMaterialSelect(item.title)}
                        className={`flex items-start gap-2.5 cursor-pointer rounded-lg p-2 transition ${
                          isSelected ? 'bg-teal-50 text-teal-950' : 'hover:bg-slate-50 text-ink/80'
                        }`}
                      >
                        {isSelected ? (
                          <CheckSquare size={17} className="text-teal-600 shrink-0 mt-0.5" />
                        ) : (
                          <Square size={17} className="text-ink/30 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-700 block">
                            {item.code}
                          </span>
                          <span className="text-xs font-bold leading-tight">{item.title}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowGenerateModal(false)}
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
                      Generating Deck...
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} />
                      Generate Deck
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PPT Slide Deck Viewer Modal */}
      {activeDeck && (
        <PresentationViewer
          deck={activeDeck}
          onClose={() => setActiveDeck(null)}
        />
      )}

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        title="Delete flashcard deck?"
        message={`You are about to permanently delete ${selectedDeckFilenames.length === 1 ? 'this deck' : `these ${selectedDeckFilenames.length} decks`}. This cannot be undone.`}
        confirmLabel="Delete"
        isConfirming={isDeletingDecks}
        onCancel={() => {
          setShowDeleteConfirm(false);
          if (!isSelectingDecks) {
            setSelectedDeckFilenames([]);
          }
        }}
        onConfirm={handleDeleteSelectedDecks}
      />
    </div>
  );
}