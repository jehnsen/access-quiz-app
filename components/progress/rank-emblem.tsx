import { TIERS, type TierName } from '@/lib/game/progress';

const COLORS: Record<TierName, string> = {
  Rookie: '#a5c6bf',
  Scholar: '#74dca8',
  Specialist: '#6fcbf5',
  Expert: '#c3b1f0',
  Master: '#ffb81c',
  Grandmaster: '#ff7d5e',
};

interface RankEmblemProps {
  tier: TierName;
  level: number;
  className?: string;
}

/** A shield with the level on it. Every second tier adds a chevron, the ones between add wings. */
export function RankEmblem({ tier, level, className = 'size-20' }: RankEmblemProps) {
  const step = TIERS.findIndex(({ name }) => name === tier);
  const chevrons = Math.floor(step / 2) + 1;
  const color = COLORS[tier];
  return (
    <svg aria-hidden viewBox="0 0 80 72" className={`shrink-0 ${className}`}>
      {step % 2 === 1 && (
        <path d="M12 14 2 8v20l10 14z M68 14l10-6v20L68 42z" fill={color} fillOpacity="0.55" />
      )}
      <path d="M20 4h40l6 6v32L40 68 14 42V10z" className="fill-stage" stroke={color} strokeWidth="3" />
      <text x="40" y="36" textAnchor="middle" fontSize="28" className="font-display" fill={color}>
        {level}
      </text>
      {Array.from({ length: chevrons }, (_, i) => (
        <path key={i} d={`M${29 + i * 3} ${43 + i * 6}l${11 - i * 3} ${8 - i * 2} ${11 - i * 3}-${8 - i * 2}`} fill="none" stroke={color} strokeWidth="3" />
      ))}
    </svg>
  );
}
