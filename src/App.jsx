import { Menu } from 'lucide-react'
import { useState } from 'react'
import Chat from './components/Chat'
import Dashboard from './components/Dashboard'
import Flashcards from './components/Flashcards'
import Library from './components/Library'
import Schedule from './components/Schedule'
import Sidebar from './components/Sidebar'

const views = { Dashboard, Library, Schedule, Chat, Flashcards }

export default function App() {
  const [activeView, setActiveView] = useState('dashboard')
  const [menuOpen, setMenuOpen] = useState(false)
  const ActiveComponent = views[activeView === 'chat' ? 'Chat' : activeView[0].toUpperCase() + activeView.slice(1)]

  return <main className="min-h-screen bg-canvas lg:flex"><Sidebar activeView={activeView} setActiveView={setActiveView} open={menuOpen} onClose={() => setMenuOpen(false)} /><div className="min-w-0 flex-1"><div className="flex h-16 items-center border-b border-ink/5 bg-paper/80 px-5 backdrop-blur lg:hidden"><button aria-label="Open navigation" onClick={() => setMenuOpen(true)} className="rounded-lg p-2 text-ink hover:bg-teal-50"><Menu size={21} /></button><span className="ml-3 font-display text-lg">Lakad Matatag</span></div><div className="p-5 sm:p-8 lg:p-10"><ActiveComponent setActiveView={setActiveView} /></div></div></main>
}