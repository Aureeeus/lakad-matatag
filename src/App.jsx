import { Menu } from 'lucide-react'
import { useState, useCallback } from 'react'
import Chat from './components/Chat'
import Flashcards from './components/Flashcards'
import Library from './components/Library'
import Schedule from './components/Schedule'
import Sidebar from './components/Sidebar'

export default function App() {
  const [activeView, setActiveView] = useState('chat')
  const [menuOpen, setMenuOpen] = useState(false)
  const [pendingDeckFilename, setPendingDeckFilename] = useState(null)

  const openFlashcardDeck = useCallback((filename) => {
    setPendingDeckFilename(filename)
    setActiveView('flashcards')
  }, [])

  const onDeckOpened = useCallback(() => {
    setPendingDeckFilename(null)
  }, [])

  return (
    <main className="min-h-screen bg-canvas lg:flex">
      <Sidebar activeView={activeView} setActiveView={setActiveView} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="min-w-0 flex-1">
        <div className="flex h-16 items-center border-b border-ink/5 bg-paper/80 px-5 backdrop-blur lg:hidden">
          <button aria-label="Open navigation" onClick={() => setMenuOpen(true)} className="rounded-lg p-2 text-ink hover:bg-teal-50">
            <Menu size={21} />
          </button>
          <div className="ml-3 flex items-center gap-2.5">
            <img src="/logo.png" alt="Lakad Logo" className="h-8 w-8 shrink-0 object-contain rounded-lg bg-teal-50/80 p-0.5 border border-teal-100/80 shadow-xs" />
            <span className="font-display text-lg">Lakad Matatag</span>
          </div>
        </div>
        <div className="p-5 sm:p-8 lg:p-10">
          <div className={activeView === 'library' ? 'block' : 'hidden'}><Library setActiveView={setActiveView} /></div>
          <div className={activeView === 'schedule' ? 'block' : 'hidden'}><Schedule setActiveView={setActiveView} /></div>
          <div className={activeView === 'chat' ? 'block' : 'hidden'}><Chat setActiveView={setActiveView} openFlashcardDeck={openFlashcardDeck} /></div>
          <div className={activeView === 'flashcards' ? 'block' : 'hidden'}><Flashcards setActiveView={setActiveView} pendingDeckFilename={pendingDeckFilename} onDeckOpened={onDeckOpened} /></div>
        </div>
      </div>
    </main>
  )
}