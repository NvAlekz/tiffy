import { Loader2, X } from 'lucide-react';
import { cn } from '../lib/utils';

export default function ConfirmDialog({ open, title, description, confirmLabel, loading, onConfirm, onCancel }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 px-4" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="tiffy-enter w-full max-w-[320px] rounded-[14px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] p-4 shadow-xl shadow-black/40"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-[var(--tiffy-text)]">{title}</p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--tiffy-textMuted)]">{description}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cerrar"
            className="grid size-6 shrink-0 place-items-center rounded-md text-[var(--tiffy-textMuted)] transition-colors duration-150 hover:bg-[var(--tiffy-surface)] hover:text-[var(--tiffy-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40"
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="h-8 rounded-lg px-3 text-[11.5px] font-medium text-[var(--tiffy-textSoft)] transition-colors duration-150 hover:bg-[var(--tiffy-surface)] hover:text-[var(--tiffy-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={cn(
              'flex h-8 items-center gap-1.5 rounded-lg px-3 text-[11.5px] font-medium transition-colors duration-150',
              'bg-[var(--tiffy-accent)] text-[var(--tiffy-accentText)] hover:bg-[var(--tiffy-accentHover)]',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40 disabled:pointer-events-none disabled:opacity-50',
            )}
          >
            {loading ? <Loader2 size={13} strokeWidth={1.5} className="animate-spin" /> : null}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
