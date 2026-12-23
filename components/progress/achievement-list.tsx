import { Icon, type IconName } from '@/components/ui/icon';
import { ProgressBar } from '@/components/ui/progress-bar';
import type { Achievement, AchievementId } from '@/lib/game/progress';

const ICONS: Record<AchievementId, IconName> = {
  'first-win': 'trophy',
  flawless: 'diamond',
  'on-a-roll': 'flame',
  quickdraw: 'bolt',
  polymath: 'compass',
  'deep-end': 'peaks',
  regular: 'calendar',
  century: 'book',
};

export function AchievementList({ items, className = '' }: { items: readonly Achievement[]; className?: string }) {
  return (
    <ul className={`grid gap-x-6 gap-y-5 ${className}`}>
      {items.map(({ id, name, description, count, target, unlocked }) => (
        <li key={id} className="flex gap-3.5">
          <span
            className={`grid size-12 shrink-0 place-items-center cut-12 ${unlocked ? 'bg-marigold text-on-marigold' : 'border border-hairline bg-sunken text-muted'}`}
          >
            <Icon name={ICONS[id]} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-baseline justify-between gap-3">
              <strong className="font-bold">{name}</strong>
              <span className={`text-sm tabular-nums ${unlocked ? 'font-bold text-good' : 'text-muted'}`}>
                {unlocked ? 'Unlocked' : `${count} of ${target}`}
              </span>
            </p>
            <p className="text-sm text-muted">{description}</p>
            {!unlocked && target > 1 && <ProgressBar value={count} max={target} className="mt-2 h-1.5" />}
          </div>
        </li>
      ))}
    </ul>
  );
}
