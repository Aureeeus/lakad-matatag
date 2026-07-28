import { RotateCw } from 'lucide-react'
import { useState } from 'react'

export default function FlipCard({ card }) {
  const [flipped, setFlipped] = useState(false)
  return <button onClick={() => setFlipped(!flipped)} className="flip-card h-56 w-full text-left" aria-label="Flip flashcard"><span className={`flip-card-inner ${flipped ? 'is-flipped' : ''}`}><span className="flip-card-face flip-card-front flex flex-col justify-between bg-teal-600 p-5 text-white"><span className="flex items-center justify-between text-xs font-extrabold uppercase tracking-[0.12em] text-teal-100">Flip card <RotateCw size={16} /></span><strong className="font-display text-2xl leading-snug">{card.front}</strong><span className="text-xs font-bold text-teal-100">Click to reveal</span></span><span className="flip-card-face flip-card-back flex flex-col justify-between bg-[#FCECD7] p-5 text-ink"><span className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/50">Answer</span><strong className="font-display text-3xl leading-snug">{card.back}</strong><span className="text-xs font-bold text-ink/55">Click to return</span></span></span></button>
}