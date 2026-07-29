import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, X, Maximize2, Minimize2, RotateCw, BookOpen, HelpCircle, Languages, Loader2 } from 'lucide-react';
import MathText from './MathText';
import { translateFlashcardDeckApi } from '../services/api';

export default function PresentationViewer({ deck, onClose }) {
  const [displayedDeck, setDisplayedDeck] = useState(deck);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState(deck?.language || 'English');
  const [isTranslating, setIsTranslating] = useState(false);

  const slides = displayedDeck?.slides || [];
  const currentSlide = slides[currentSlideIndex] || {};
  const totalSlides = slides.length;

  useEffect(() => {
    setDisplayedDeck(deck);
    setSelectedLanguage(deck?.language || 'English');
    setCurrentSlideIndex(0);
    setIsFlipped(false);
  }, [deck]);

  const handleLanguageChange = async (event) => {
    const language = event.target.value;
    if (language === selectedLanguage || !deck?.filename) return;

    setIsTranslating(true);
    const translatedDeck = await translateFlashcardDeckApi(deck.filename, language);
    setIsTranslating(false);
    if (translatedDeck?.error) {
      alert(translatedDeck.message);
      return;
    }
    setDisplayedDeck({ ...translatedDeck, filename: deck.filename });
    setSelectedLanguage(language);
    setCurrentSlideIndex(0);
    setIsFlipped(false);
  };

  const handleNext = () => {
    if (currentSlideIndex < totalSlides - 1) {
      setCurrentSlideIndex((prev) => prev + 1);
      setIsFlipped(false);
    }
  };

  const handlePrev = () => {
    if (currentSlideIndex > 0) {
      setCurrentSlideIndex((prev) => prev - 1);
      setIsFlipped(false);
    }
  };

  const toggleFlip = () => {
    setIsFlipped((prev) => !prev);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch((err) => console.log(err));
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch((err) => console.log(err));
      }
      setIsFullscreen(false);
    }
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        handleNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        handlePrev();
      } else if (e.key === ' ' || e.code === 'Space') {
        if (currentSlide.card_mode === 'flippable') {
          e.preventDefault();
          toggleFlip();
        }
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentSlideIndex, totalSlides, currentSlide, onClose]);

  if (!deck || totalSlides === 0) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white select-none backdrop-blur-md">
      {/* Top Bar */}
      <header className="flex h-16 items-center justify-between border-b border-slate-800 bg-slate-900/90 px-6 backdrop-blur">
        <div className="flex items-center gap-3">
          <span className="rounded-lg bg-teal-500/20 px-3 py-1 text-xs font-bold text-teal-300 border border-teal-500/30">
            {displayedDeck.subject || 'Material'} · {displayedDeck.grade || 'Deck'}
          </span>
          <h2 className="font-display text-lg font-bold text-slate-100 truncate max-w-md sm:max-w-xl">
            {displayedDeck.title}
          </h2>
        </div>
        
        <div className="flex items-center gap-2">
          <label className="relative inline-flex h-9 items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 text-xs font-semibold text-slate-100">
            {isTranslating ? <Loader2 size={16} className="animate-spin text-teal-300" /> : <Languages size={16} className="text-teal-300" />}
            <span className="hidden md:inline">Deck language</span>
            <select
              value={selectedLanguage}
              onChange={handleLanguageChange}
              disabled={isTranslating}
              aria-label="Deck language"
              className="cursor-pointer bg-transparent pr-1 text-xs font-bold outline-none disabled:cursor-wait"
            >
              <option value="English" className="text-ink">English</option>
              <option value="Tagalog" className="text-ink">Tagalog</option>
              <option value="Cebuano" className="text-ink">Cebuano</option>
              <option value="Ilonggo" className="text-ink">Ilonggo</option>
            </select>
          </label>

          <button
            onClick={toggleFullscreen}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition"
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            <span className="hidden sm:inline">{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
          </button>

          <button
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-rose-500/20 p-2 text-rose-300 hover:bg-rose-500/30 transition"
            title="Close presentation (Esc)"
          >
            <X size={20} />
          </button>
        </div>
      </header>

      {/* Main Slide Stage */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8 overflow-hidden relative">
        <div className="w-full max-w-4xl h-[70vh] max-h-[580px] flex flex-col justify-between rounded-3xl border border-slate-800 bg-gradient-to-b from-slate-900 via-slate-900/90 to-slate-950 p-8 shadow-2xl relative">
          
          {/* Card Mode Badge */}
          <div className="flex items-center justify-between mb-4">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold tracking-wider uppercase ${
              currentSlide.card_mode === 'flippable' 
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' 
                : 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
            }`}>
              {currentSlide.card_mode === 'flippable' ? <HelpCircle size={14} /> : <BookOpen size={14} />}
              {currentSlide.card_mode === 'flippable' ? 'Interactive Question Card (Flippable)' : 'Static Informational Slide'}
            </span>

            <span className="text-xs font-extrabold tracking-widest text-slate-400 uppercase">
              Slide {currentSlideIndex + 1} of {totalSlides}
            </span>
          </div>

          {/* Slide Content */}
          {currentSlide.card_mode === 'flippable' ? (
            /* Flippable Card Container */
            <div 
              onClick={toggleFlip}
              className="flex-1 cursor-pointer my-2 flex flex-col justify-between rounded-2xl border border-slate-700/60 bg-slate-800/40 p-6 sm:p-8 hover:border-amber-500/40 transition-all duration-300 relative group overflow-y-auto"
            >
              <div>
                <p className="text-xs font-extrabold tracking-widest uppercase text-amber-400">
                  {currentSlide.subheading || 'Sample Problem'}
                </p>
                <h3 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-white">
                  <MathText text={currentSlide.heading} />
                </h3>

                <div className="mt-6 p-6 rounded-xl border border-slate-700/80 bg-slate-950/80 min-h-[160px] flex items-center">
                  {!isFlipped ? (
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-400/80 block mb-2">
                        Question / Problem Statement:
                      </span>
                      <p className="text-base sm:text-xl font-semibold leading-relaxed text-slate-100">
                        <MathText text={currentSlide.description_unflip || currentSlide.description} />
                      </p>
                    </div>
                  ) : (
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 block mb-2">
                        Solution / Answer:
                      </span>
                      <p className="text-base sm:text-xl font-semibold leading-relaxed text-emerald-100 whitespace-pre-line">
                        <MathText text={currentSlide.description_flip || 'Solution provided.'} />
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between text-xs font-bold text-slate-400">
                <span className="flex items-center gap-1.5 text-amber-300/80 group-hover:text-amber-300">
                  <RotateCw size={15} className={`transition-transform duration-300 ${isFlipped ? 'rotate-180' : ''}`} />
                  {isFlipped ? 'Click or press Space to see Question' : 'Click or press Space to reveal Answer'}
                </span>
                <span className="rounded-md bg-slate-700/50 px-2 py-1 text-[10px] uppercase text-slate-300">
                  {isFlipped ? 'Back (Solution)' : 'Front (Question)'}
                </span>
              </div>
            </div>
          ) : (
            /* Static Card Content */
            <div className="flex-1 my-2 flex flex-col justify-between rounded-2xl border border-slate-700/60 bg-slate-800/40 p-6 sm:p-8 overflow-y-auto">
              <div>
                <p className="text-xs font-extrabold tracking-widest uppercase text-teal-400">
                  {currentSlide.subheading || 'Concept Explanation'}
                </p>
                <h3 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-white">
                  <MathText text={currentSlide.heading} />
                </h3>
                <div className="mt-6 text-base sm:text-lg font-semibold leading-relaxed text-slate-200">
                  <MathText text={currentSlide.description} />
                </div>
              </div>
              <div className="mt-4 text-xs font-semibold text-slate-500">
                Static Slide · General Information & Reading
              </div>
            </div>
          )}

          {/* Bottom Progress Bar */}
          <div className="w-full bg-slate-800 h-1.5 rounded-full mt-4 overflow-hidden">
            <div 
              className="bg-gradient-to-r from-teal-500 to-amber-400 h-full transition-all duration-300"
              style={{ width: `${((currentSlideIndex + 1) / totalSlides) * 100}%` }}
            />
          </div>

        </div>
      </main>

      {/* Bottom Navigation Toolbar */}
      <footer className="flex h-16 items-center justify-between border-t border-slate-800 bg-slate-900/90 px-6 backdrop-blur">
        <div className="text-xs font-medium text-slate-400 hidden sm:block">
          Use <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">←</kbd> <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">→</kbd> arrow keys to navigate slides.
        </div>

        <div className="flex items-center gap-4 mx-auto sm:mx-0">
          <button
            onClick={handlePrev}
            disabled={currentSlideIndex === 0}
            className={`flex items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-bold transition ${
              currentSlideIndex === 0 
                ? 'border-slate-800 text-slate-600 bg-slate-900/50 cursor-not-allowed' 
                : 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700 hover:border-slate-600'
            }`}
          >
            <ChevronLeft size={18} />
            Previous
          </button>

          <span className="text-sm font-bold text-slate-300 px-2">
            {currentSlideIndex + 1} / {totalSlides}
          </span>

          <button
            onClick={handleNext}
            disabled={currentSlideIndex === totalSlides - 1}
            className={`flex items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-bold transition ${
              currentSlideIndex === totalSlides - 1 
                ? 'border-slate-800 text-slate-600 bg-slate-900/50 cursor-not-allowed' 
                : 'border-teal-500/40 bg-teal-600 text-white hover:bg-teal-500 shadow-lg shadow-teal-900/20'
            }`}
          >
            Next
            <ChevronRight size={18} />
          </button>
        </div>
      </footer>
    </div>
  );
}
