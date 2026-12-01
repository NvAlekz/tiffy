import { cn } from '../lib/utils';

export default function Logo({ className, iconSize = 18 }) {
  return (
    <span className={cn('grid shrink-0 place-items-center text-[var(--tiffy-accent)]', className)}>
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
        style={{ width: iconSize, height: iconSize }}
      >
        <path
          d="M4.25 7.45A3.2 3.2 0 0 1 7.45 4.25h9.1a3.2 3.2 0 0 1 3.2 3.2v5.2a3.2 3.2 0 0 1-3.2 3.2h-5.3L7.5 19.4v-3.55a3.2 3.2 0 0 1-3.25-3.2v-5.2Z"
          fill="currentColor"
          fillOpacity="0.10"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        <path
          d="M6.7 10.1c1.4-1.3 3.18-1.95 5.3-1.95s3.9.65 5.3 1.95c-1.4 1.3-3.18 1.95-5.3 1.95s-3.9-.65-5.3-1.95Z"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="10.1" r="1.55" fill="currentColor" />
        <path d="M12 6.15v-1.1M18.45 7.4l.85-.55M5.55 7.4l-.85-.55" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        <path
          d="M6.2 13.95c1.55.82 3.48 1.23 5.8 1.23 2.28 0 4.22-.4 5.8-1.23"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinecap="round"
          strokeDasharray="1.35 1.65"
          opacity="0.75"
        />
      </svg>
    </span>
  );
}
