import { cn } from '../lib/utils';

/**
 * Signature detail: a hairline carrier line with a single mark on it.
 * Used wherever the app states that the room link is alive.
 */
export default function CarrierMark({ className, tone = 'live' }) {
  const markColor =
    tone === 'live'
      ? 'bg-[var(--tiffy-accent)]'
      : tone === 'error'
        ? 'bg-rose-400'
        : 'bg-[var(--tiffy-textMuted)]';

  return (
    <span className={cn('relative flex h-1 w-full items-center', className)} aria-hidden="true">
      <span className="h-px w-full bg-[var(--tiffy-line)]" />
      <span className={cn('absolute left-[68%] size-[3px] rounded-full', markColor)} />
    </span>
  );
}
