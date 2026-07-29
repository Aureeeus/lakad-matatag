import {
  BookOpen,
  Send,
  Sparkles,
  Globe,
  Loader2,
  Layers,
  ExternalLink,
  Plus,
  Trash2,
  MessageSquare,
  PanelLeftClose,
  PanelLeft,
  Search,
  Download,
  FileText,
  GripVertical,
} from 'lucide-react';
import { useState, useRef, useEffect, useCallback } from 'react';
import { sendChatMessageApi } from '../services/api';
import FormattedText from './FormattedText';

const STORAGE_KEY = 'lakad_chat_sessions_v1';
const API_BASE_URL = 'http://localhost:8000/api';

const defaultWelcomeMessage = {
  id: 'welcome',
  role: 'assistant',
  text: "Hello! I'm **Lakad Assistant** ΓÇö your AI teaching companion for Grade 3.\n\nHere is what I can do for you:\n- **Answer library questions**: Grounded strictly on your uploaded materials.\n- **Search the Web**: If no local reference exists, I'll search online and cite external sources with clickable links.\n- **Generate Flashcards**: Ask me to *\"generate flashcards on [topic]\"* to automatically build a deck!",
  sources: [],
  web_sources: [],
};

const createNewSession = (title = 'New Conversation') => ({
  id: `session-${Date.now()}`,
  title,
  createdAt: new Date().toISOString(),
  messages: [defaultWelcomeMessage],
});

export default function Chat({ setActiveView }) {
  // ΓöÇΓöÇ Sessions & Local Storage ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
  const [sessions, setSessions] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.warn('Failed to load chat history:', e);
    }
    return [createNewSession('Fractions & Teaching Ideas')];
  });

  const [activeSessionId, setActiveSessionId] = useState(() => {
    return sessions[0]?.id || createNewSession().id;
  });

  // ΓöÇΓöÇ Sidebar Resizing State ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
  const [showHistoryPane, setShowHistoryPane] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(280); // in pixels
  const [isDragging, setIsDragging] = useState(false);

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const chatEndRef = useRef(null);

  // Save sessions to localStorage whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    } catch (e) {
      console.warn('Failed to save chat sessions:', e);
    }
  }, [sessions]);

  // Handle Drag Resizing
  const startResizing = useCallback((e) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const stopResizing = useCallback(() => {
    setIsDragging(false);
  }, []);

  const resize = useCallback(
    (e) => {
      if (isDragging) {
        // Calculate new width relative to container
        const container = document.getElementById('chat-main-container');
        if (container) {
          const rect = container.getBoundingClientRect();
          const newWidth = e.clientX - rect.left;
          if (newWidth >= 180 && newWidth <= 460) {
            setSidebarWidth(newWidth);
          }
        }
      }
    },
    [isDragging]
  );

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', resize);
      window.addEventListener('mouseup', stopResizing);
    } else {
      window.removeEventListener('mousemove', resize);
      window.removeEventListener('mouseup', stopResizing);
    }
    return () => {
      window.removeEventListener('mousemove', resize);
      window.removeEventListener('mouseup', stopResizing);
    };
  }, [isDragging, resize, stopResizing]);

  // Current active session
  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0];
  const messages = activeSession ? activeSession.messages : [];

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // ΓöÇΓöÇ Session Operations ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
  const handleNewChat = () => {
    const newSess = createNewSession();
    setSessions((prev) => [newSess, ...prev]);
    setActiveSessionId(newSess.id);
  };

  const handleDeleteSession = (e, sessionId) => {
    e.stopPropagation();
    if (sessions.length <= 1) {
      const fresh = createNewSession();
      setSessions([fresh]);
      setActiveSessionId(fresh.id);
      return;
    }
    const updated = sessions.filter((s) => s.id !== sessionId);
    setSessions(updated);
    if (activeSessionId === sessionId) {
      setActiveSessionId(updated[0].id);
    }
  };

  const updateActiveSessionMessages = (newMessages, autoTitle = null) => {
    setSessions((prev) =>
      prev.map((sess) => {
        if (sess.id !== activeSessionId) return sess;
        let title = sess.title;
        if (autoTitle && (sess.title === 'New Conversation' || sess.title.startsWith('New '))) {
          title = autoTitle.length > 28 ? autoTitle.slice(0, 28) + '...' : autoTitle;
        }
        return {
          ...sess,
          title,
          messages: newMessages,
        };
      })
    );
  };

  // ΓöÇΓöÇ Sending Messages ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
  const sendMessage = async () => {
    const text = input.trim();
    if (!text || isLoading) return;

    const teacherMsg = { id: Date.now(), role: 'teacher', text };
    const updatedMessages = [...messages, teacherMsg];
    updateActiveSessionMessages(updatedMessages, text);
    setInput('');
    setIsLoading(true);

    try {
      const historyForApi = messages
        .filter((m) => m.id !== 'welcome')
        .map((m) => ({ role: m.role, text: m.text }));

      const data = await sendChatMessageApi(text, historyForApi);

      const assistantMsg = {
        id: `${Date.now()}-reply`,
        role: 'assistant',
        text: data.reply || 'Sorry, I could not generate a response.',
        sources: data.sources || [],
        web_sources: data.web_sources || [],
        generated_flashcards_id: data.generated_flashcards_id || null,
        generated_flashcards_filename: data.generated_flashcards_filename || null,
      };

      updateActiveSessionMessages([...updatedMessages, assistantMsg]);
    } catch (err) {
      updateActiveSessionMessages([
        ...updatedMessages,
        {
          id: `${Date.now()}-error`,
          role: 'assistant',
          text: 'Something went wrong while connecting to the server. Please try again.',
          sources: [],
          web_sources: [],
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenFlashcards = (filename) => {
    if (filename) {
      localStorage.setItem('autoOpenDeck', filename);
      if (setActiveView) setActiveView('flashcards');
    }
  };

  // Extract domain from URL
  const getDomain = (urlStr) => {
    try {
      const url = new URL(urlStr);
      return url.hostname.replace('www.', '');
    } catch {
      return 'web source';
    }
  };

  const filteredSessions = sessions.filter((s) =>
    s.title.toLowerCase().includes(historySearch.toLowerCase())
  );

  return (
    <div className="mx-auto flex max-w-6xl flex-col">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-extrabold uppercase tracking-[0.16em] text-teal-600">
            Ask Lakad Assistant
          </p>
          <h1 className="mt-1 font-display text-4xl">Interactive AI Assistant</h1>
          <p className="mt-1 max-w-xl font-semibold text-ink/60">
            Grounded on your library. Automatic web search with explicit source citations when no
            local reference exists.
          </p>
        </div>
        <button
          onClick={() => setShowHistoryPane(!showHistoryPane)}
          className="flex items-center gap-2 rounded-xl border border-ink/10 bg-paper px-4 py-2 text-sm font-extrabold text-ink/70 shadow-sm transition hover:bg-teal-50 hover:text-teal-700"
        >
          {showHistoryPane ? <PanelLeftClose size={18} /> : <PanelLeft size={18} />}
          <span>{showHistoryPane ? 'Hide History' : 'Show History'}</span>
        </button>
      </header>

      {/* Main Container */}
      <div
        id="chat-main-container"
        className={`relative flex min-h-[640px] overflow-hidden rounded-2xl border border-ink/10 bg-paper shadow-lift select-none ${
          isDragging ? 'cursor-col-resize' : ''
        }`}
      >
        {/* ΓöÇΓöÇ Chat History Sidebar Pane (Resizable) ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ */}
        {showHistoryPane && (
          <aside
            style={{ width: `${sidebarWidth}px` }}
            className="shrink-0 border-r border-ink/10 bg-[#FAF7F0] p-4 flex flex-col transition-all duration-75"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-teal-700">
                <MessageSquare size={14} />
                Chat History
              </span>
              <button
                onClick={handleNewChat}
                className="flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-xs font-extrabold text-white shadow-soft transition hover:bg-teal-700"
              >
                <Plus size={13} />
                New Chat
              </button>
            </div>

            {/* Search History */}
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-ink/10 bg-white px-2.5 py-1.5 text-xs">
              <Search size={14} className="text-ink/40" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search history..."
                className="w-full min-w-0 bg-transparent font-semibold outline-none placeholder:text-ink/40"
              />
            </div>

            {/* Session List */}
            <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[520px] pr-1">
              {filteredSessions.map((sess) => {
                const isActive = sess.id === activeSessionId;
                return (
                  <div
                    key={sess.id}
                    onClick={() => setActiveSessionId(sess.id)}
                    className={`group flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition ${
                      isActive
                        ? 'bg-teal-600 text-white shadow-sm'
                        : 'bg-white text-ink/75 border border-ink/5 hover:bg-teal-50 hover:text-teal-900'
                    }`}
                  >
                    <div className="min-w-0 flex-1 pr-1.5">
                      <p className="truncate font-extrabold">{sess.title}</p>
                      <span className={`block text-[10px] ${isActive ? 'text-teal-100' : 'text-ink/40'}`}>
                        {new Date(sess.createdAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <button
                      onClick={(e) => handleDeleteSession(e, sess.id)}
                      title="Delete chat"
                      className={`rounded-md p-1 transition ${
                        isActive
                          ? 'text-teal-200 hover:bg-teal-700 hover:text-white'
                          : 'text-ink/30 hover:bg-red-50 hover:text-red-600'
                      }`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}

              {filteredSessions.length === 0 && (
                <p className="py-4 text-center text-xs font-semibold text-ink/40">
                  No conversations found.
                </p>
              )}
            </div>
          </aside>
        )}

        {/* ΓöÇΓöÇ Vertical Drag Resizer Bar ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ */}
        {showHistoryPane && (
          <div
            onMouseDown={startResizing}
            className="group relative flex w-2.5 cursor-col-resize items-center justify-center bg-ink/5 transition hover:bg-teal-300/60 active:bg-teal-500"
            title="Drag to resize sidebar"
          >
            <div className="h-8 w-1 rounded-full bg-ink/20 group-hover:bg-teal-700" />
          </div>
        )}

        {/* ΓöÇΓöÇ Main Chat Area ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ */}
        <section className="flex flex-1 flex-col min-w-0 bg-paper">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-ink/10 px-5 py-3.5 bg-paper">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-600 text-white shadow-soft">
                <Sparkles size={18} />
              </span>
              <div>
                <strong className="block text-sm font-extrabold text-ink">Lakad Assistant</strong>
                <span className="text-xs font-bold text-teal-600">
                  Library Grounding + Web Sources
                </span>
              </div>
            </div>
            <div className="rounded-full bg-[#F1E6CE] px-3 py-1 text-xs font-extrabold text-ink/75">
              Grade 3 Context
            </div>
          </div>

          {/* Messages Feed */}
          <div className="flex-1 space-y-4 overflow-y-auto bg-[#FCFAF5] p-5 md:p-6 min-h-[440px] max-h-[540px]">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex flex-col ${
                  message.role === 'teacher' ? 'items-end' : 'items-start'
                }`}
              >
                {message.role === 'teacher' ? (
                  /* Compact Content-Fit Teacher / User Bubble */
                  <div className="w-fit max-w-[75%] rounded-2xl rounded-tr-sm bg-gradient-to-r from-teal-600 to-teal-700 px-4 py-2.5 text-sm font-semibold leading-relaxed text-white shadow-soft">
                    {message.text}
                  </div>
                ) : (
                  /* Assistant Bubble + Sources */
                  <div className="w-full max-w-[85%] space-y-2.5">
                    <div className="rounded-2xl rounded-tl-sm border border-ink/10 bg-white px-5 py-4 text-sm font-medium leading-relaxed text-ink shadow-sm">
                      <FormattedText content={message.text} />
                    </div>

                    {/* Local Library Sources (Clickable Download / View Links) */}
                    {message.sources && message.sources.length > 0 && (
                      <div className="rounded-xl border border-teal-200 bg-teal-50/80 p-3 shadow-sm">
                        <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-teal-800">
                          <BookOpen size={14} className="text-teal-600" />
                          Grounded on Library Materials
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {message.sources.map((src, i) => {
                            const isObject = typeof src === 'object' && src !== null;
                            const title = isObject ? src.title : src;
                            const filename = isObject ? src.filename : src;
                            const downloadUrl = isObject
                              ? `${API_BASE_URL}${src.download_url}`
                              : `${API_BASE_URL}/library/download/${encodeURIComponent(filename)}`;

                            return (
                              <a
                                key={i}
                                href={downloadUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`Click to download/view ${title}`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-xs font-bold text-teal-900 shadow-xs transition hover:bg-teal-600 hover:text-white"
                              >
                                <FileText size={13} />
                                <span>{title}</span>
                                <Download size={12} className="opacity-70" />
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Enhanced Web Search Citation Cards */}
                    {message.web_sources && message.web_sources.length > 0 && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 shadow-sm">
                        <p className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-800">
                          <Globe size={14} className="text-amber-600" />
                          Web References & Sources Found
                        </p>
                        <div className="space-y-2">
                          {message.web_sources.map((ws, idx) => {
                            const domain = getDomain(ws.url);
                            return (
                              <a
                                key={idx}
                                href={ws.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="group flex items-start justify-between gap-3 rounded-lg border border-amber-200/80 bg-white p-2.5 text-xs font-bold text-ink transition hover:border-amber-400 hover:shadow-sm"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="mb-1 flex items-center gap-2">
                                    <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-amber-900">
                                      {domain}
                                    </span>
                                  </div>
                                  <p className="truncate font-extrabold text-amber-950 group-hover:text-teal-700">
                                    {ws.title}
                                  </p>
                                </div>
                                <span className="mt-0.5 flex shrink-0 items-center gap-1 rounded bg-amber-50 px-2 py-1 text-[11px] font-extrabold text-amber-800 group-hover:bg-teal-600 group-hover:text-white">
                                  Visit Source
                                  <ExternalLink size={12} />
                                </span>
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Generated Flashcards Button */}
                    {message.generated_flashcards_filename && (
                      <button
                        onClick={() =>
                          handleOpenFlashcards(message.generated_flashcards_filename)
                        }
                        className="flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-sm font-extrabold text-violet-800 shadow-sm transition hover:bg-violet-100 hover:shadow"
                      >
                        <Layers size={17} className="text-violet-600" />
                        <span>Open Generated Flashcard Deck</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}

            {/* Loading Indicator */}
            {isLoading && (
              <div className="flex flex-col items-start">
                <div className="flex items-center gap-3 rounded-2xl rounded-tl-sm border border-ink/10 bg-white px-5 py-3.5 shadow-sm">
                  <Loader2 size={18} className="animate-spin text-teal-600" />
                  <span className="text-sm font-extrabold text-ink/60">
                    Thinking...
                  </span>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Input Area */}
          <div className="border-t border-ink/10 bg-paper p-4">
            <div className="flex gap-2 rounded-xl border border-ink/15 bg-white p-2 shadow-inner">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
                placeholder="Ask a question, search a topic, or say 'generate flashcards on...' "
                className="min-w-0 flex-1 rounded-lg px-3 text-sm font-semibold outline-none placeholder:text-ink/40"
                disabled={isLoading}
              />
              <button
                aria-label="Send message"
                onClick={sendMessage}
                disabled={isLoading || !input.trim()}
                className="grid h-10 w-10 place-items-center rounded-lg bg-teal-600 text-white transition hover:bg-teal-700 disabled:opacity-40"
              >
                <Send size={17} />
              </button>
            </div>
            <p className="mt-2 text-center text-xs font-semibold text-ink/45">
              Clickable download links for library materials & full web URL references when searching online.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
