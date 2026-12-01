import { AlertCircle, CheckCircle, Info, X } from 'lucide-react';
import { cn } from '../lib/utils';

const TONE = {
  error: { icon: AlertCircle, color: 'text-rose-400', bar: 'bg-rose-400' },
  success: { icon: CheckCircle, color: 'text-[var(--tiffy-accent)]', bar: 'bg-[var(--tiffy-accent)]' },
  info: { icon: Info, color: 'text-[var(--tiffy-textSoft)]', bar: 'bg-[var(--tiffy-textMuted)]' },
};

export default function Toast({ toast, onClose }) {
  if (!toast) return null;

  const tone = TONE[toast.tone] || TONE.info;
  const Icon = tone.icon;

  return (
    <div
      role="status"
      className="tiffy-enter fixed bottom-[84px] left-3 right-3 z-[80] flex items-start gap-2 rounded-[10px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] p-2.5 shadow-lg shadow-black/30"
      onClick={onClose}
    >
      <span className={cn('mt-0.5 h-4 w-0.5 shrink-0 rounded-full', tone.bar)} />
      <Icon size={14} strokeWidth={1.5} className={cn('mt-0.5 shrink-0', tone.color)} />
      <p className="min-w-0 flex-1 text-[11.5px] leading-relaxed text-[var(--tiffy-text)]">{toast.message}</p>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onClose();
        }}
        aria-label="Cerrar aviso"
        className="grid size-5 shrink-0 place-items-center rounded text-[var(--tiffy-textMuted)] transition-colors duration-150 hover:text-[var(--tiffy-text)]"
      >
        <X size={12} strokeWidth={1.5} />
      </button>
    </div>
  );
}
