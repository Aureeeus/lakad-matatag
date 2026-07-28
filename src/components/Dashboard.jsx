import { ArrowRight, BookOpen, CalendarDays, MessageCircle, Sparkles } from 'lucide-react'
import { teacher, weekFocus } from '../data/mockData'

const quickActions = [
  { view: 'chat', label: 'Ask Lakad', description: 'Get a lesson-ready answer', icon: MessageCircle, color: 'bg-teal-600 text-white' },
  { view: 'flashcards', label: 'Make flashcards', description: 'Turn a competency into cards', icon: Sparkles, color: 'bg-[#FCECD7] text-ink' },
  { view: 'schedule', label: 'View schedule', description: 'See your BOW week at a glance', icon: CalendarDays, color: 'bg-[#DCEDE8] text-ink' },
]

export default function Dashboard({ setActiveView }) {
  return <div className="mx-auto max-w-6xl animate-[fadeIn_.35s_ease-out]">
    <header className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div><p className="mb-2 text-sm font-extrabold uppercase tracking-[0.16em] text-teal-600">Tuesday, July 8</p><h1 className="font-display text-4xl leading-tight text-ink">Good morning, {teacher.name}.</h1><p className="mt-2 font-semibold text-ink/65">Here is a calm look at what is ahead.</p></div>
      <div className="flex items-center gap-3 rounded-2xl bg-paper px-4 py-3 shadow-soft"><span className="grid h-9 w-9 place-items-center rounded-full bg-coral font-display text-sm text-white">MC</span><span><strong className="block text-sm">{teacher.role}</strong><span className="text-xs font-semibold text-ink/55">{teacher.school}</span></span></div>
    </header>

    <section className="relative overflow-hidden rounded-2xl bg-ink p-6 text-white shadow-lift md:p-8">
      <div className="absolute -right-16 -top-20 h-52 w-52 rounded-full bg-teal-500/40" /><div className="absolute bottom-0 right-28 h-24 w-24 rounded-full bg-sun/20" />
      <div className="relative"><div className="mb-6 flex items-center justify-between"><div><p className="text-sm font-extrabold uppercase tracking-[0.15em] text-teal-100">This week</p><h2 className="mt-1 font-display text-2xl">Three moments to prepare</h2></div><button onClick={() => setActiveView('schedule')} className="hidden items-center gap-1 text-sm font-extrabold text-white/85 hover:text-white sm:flex">Full schedule <ArrowRight size={16} /></button></div>
        <div className="grid gap-3 md:grid-cols-3">{weekFocus.map((item) => <div key={item.code + item.type} className="rounded-xl bg-white/10 p-4 backdrop-blur-sm"><div className="mb-5 flex justify-between"><span className="text-xs font-extrabold text-teal-100">{item.day}</span><span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-extrabold">{item.type}</span></div><p className="text-xs font-bold text-teal-100">{item.code}</p><p className="mt-1 font-display text-lg">{item.title}</p></div>)}</div>
      </div>
    </section>
    <section className="mt-8"><div className="mb-4 flex items-center justify-between"><h2 className="font-display text-2xl">Make today easier</h2><span className="text-sm font-bold text-ink/55">Start anywhere</span></div><div className="grid gap-4 md:grid-cols-3">{quickActions.map(({ view, label, description, icon: Icon, color }) => <button key={view} onClick={() => setActiveView(view)} className={`group flex min-h-32 items-center justify-between rounded-2xl p-5 text-left shadow-soft transition duration-200 hover:-translate-y-1 hover:shadow-lift ${color}`}><span><Icon size={21} className="mb-4" /><strong className="block font-display text-xl">{label}</strong><span className="mt-1 block text-sm font-semibold opacity-70">{description}</span></span><ArrowRight className="transition-transform group-hover:translate-x-1" size={20} /></button>)}</div></section>
    <section className="mt-8 grid items-center gap-4 rounded-2xl border border-ink/5 bg-paper p-5 shadow-soft sm:grid-cols-[auto_1fr_auto]"><span className="grid h-11 w-11 place-items-center rounded-xl bg-teal-50 text-teal-600"><BookOpen size={22} /></span><div><strong className="font-display text-lg">Your library, at a glance</strong><p className="text-sm font-semibold text-ink/60">9 teacher-ready materials · Grade 3 · Math, English, Filipino</p></div><button onClick={() => setActiveView('library')} className="text-left text-sm font-extrabold text-teal-600 hover:text-teal-700">Browse library</button></section>
  </div>
}