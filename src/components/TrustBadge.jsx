import { BadgeCheck, Clock3 } from 'lucide-react'

export default function TrustBadge({ trust }) {
  const verified = trust === 'Verified'
  const Icon = verified ? BadgeCheck : Clock3
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold ${verified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
      <Icon size={13} strokeWidth={2.5} />
      {trust}
    </span>
  )
}