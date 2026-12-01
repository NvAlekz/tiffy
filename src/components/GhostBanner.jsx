import { Ghost } from 'lucide-react';

export default function GhostBanner({ active }) {
  if (!active) return null;

  return (
    <div className="pointer-events-none absolute inset-x-0 top-[52px] z-[60] flex justify-center px-3">
      <div className="tiffy-enter flex h-7 items-center gap-1.5 rounded-lg border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] px-2 text-[11px] text-[var(--tiffy-textSoft)] shadow-md shadow-black/25">
        <Ghost size={12} strokeWidth={1.5} className="text-[var(--tiffy-accent)]" />
        <span>Clics atravesando</span>
        <kbd className="tiffy-key">Ctrl 2</kbd>
      </div>
    </div>
  );
}
