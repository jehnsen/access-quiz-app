interface ProgressBarProps {
  value: number;
  max: number;
  /** Green once complete, for achievements. */
  tone?: 'ion' | 'good';
  className?: string;
}

const TONES = { ion: ['bg-ion-bg', 'bg-ion'], good: ['bg-good-bg', 'bg-good'] } as const;

/** Decorative: always put the same numbers next to it as text. */
export function ProgressBar({ value, max, tone = 'ion', className = 'h-2' }: ProgressBarProps) {
  const [track, fill] = TONES[tone];
  return (
    <span aria-hidden className={`block overflow-hidden rounded-xs ${track} ${className}`}>
      <span
        className={`block h-full origin-left animate-charge ${fill}`}
        style={{ width: `${Math.min(100, (value / Math.max(1, max)) * 100)}%` }}
      />
    </span>
  );
}
