import { BookOpen, CalendarDays, LayoutDashboard, MessageCircle, Sparkles, X } from 'lucide-react'

const navItems = [
  { id: 'chat', label: 'Ask Lakad', icon: MessageCircle },
  { id: 'library', label: 'Library', icon: BookOpen },
  { id: 'schedule', label: 'Schedule', icon: CalendarDays },
  { id: 'flashcards', label: 'Flashcards', icon: Sparkles },
]

export default function Sidebar({ activeView, setActiveView, open, onClose }) {
  return (
    <>
      {open && <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-ink/20 lg:hidden" onClick={onClose} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col bg-paper px-5 py-6 shadow-lift transition-transform duration-300 lg:static lg:translate-x-0 lg:shadow-none ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="mb-10 flex items-center justify-between px-2">
          <button className="flex items-center gap-3 text-left group" onClick={() => setActiveView('chat')}>
            <img src="/logo.png" alt="Lakad Matatag Logo" className="h-11 w-11 shrink-0 object-contain rounded-xl bg-teal-50/80 p-0.5 border border-teal-100/80 shadow-soft transition-transform group-hover:scale-105" />
            <span><strong className="block font-display text-xl leading-none">Lakad</strong><span className="text-sm font-bold text-teal-600">MATATAG</span></span>
          </button>
          <button aria-label="Close navigation" className="rounded-lg p-2 text-ink/60 hover:bg-teal-50 lg:hidden" onClick={onClose}><X size={20} /></button>
        </div>
        <nav className="space-y-1.5" aria-label="Primary navigation">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = activeView === id
            return <button key={id} onClick={() => { setActiveView(id); onClose() }} className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-extrabold transition ${active ? 'bg-teal-50 text-teal-700 shadow-sm' : 'text-ink/60 hover:bg-teal-50/70 hover:text-ink'}`}><Icon size={19} strokeWidth={active ? 2.7 : 2.2} />{label}</button>
          })}
        </nav>
        <div className="mt-auto rounded-2xl bg-[#F1E6CE] p-4">
          <p className="font-display text-base">A small step today</p>
          <p className="mt-1 text-xs font-semibold leading-relaxed text-ink/65">Your Grade 3 materials are ready when you are.</p>
        </div>
      </aside>
    </>
  )
}