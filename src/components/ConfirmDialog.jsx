import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmDialog({ isOpen, title, message, confirmLabel = 'Delete', isConfirming = false, onCancel, onConfirm }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/45 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
      <div className="w-full max-w-md rounded-2xl border border-ink/10 bg-paper p-6 shadow-lift">
        <div className="flex items-start justify-between gap-4">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-700">
            <AlertTriangle size={22} />
          </div>
          <button onClick={onCancel} disabled={isConfirming} className="rounded-lg p-1.5 text-ink/45 transition hover:bg-ink/5 hover:text-ink disabled:cursor-not-allowed" title="Close confirmation">
            <X size={19} />
          </button>
        </div>
        <h2 id="confirm-dialog-title" className="mt-4 font-display text-2xl text-ink">{title}</h2>
        <p className="mt-2 text-sm font-semibold leading-relaxed text-ink/65">{message}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button onClick={onCancel} disabled={isConfirming} className="rounded-xl px-4 py-2.5 text-sm font-extrabold text-ink/65 transition hover:bg-ink/5 disabled:cursor-not-allowed">
            Cancel
          </button>
          <button onClick={onConfirm} disabled={isConfirming} className="inline-flex min-w-28 justify-center rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-60">
            {isConfirming ? 'Deleting...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}