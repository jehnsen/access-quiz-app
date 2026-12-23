import { Avatar } from '@/components/ui/avatar';
import { Icon, type IconName } from '@/components/ui/icon';
import { describeAward } from '@/lib/game/results';
import type { AwardView } from '@/types/events';

const ICONS: Record<AwardView['kind'], IconName> = {
  fastest: 'bolt',
  streak: 'flame',
  buzzer: 'hourglass',
  close: 'target',
  confident: 'megaphone',
};

/** The titles everyone talks about afterwards. Seen by the whole room. */
export function Awards({ awards, youId }: { awards: readonly AwardView[]; youId: string }) {
  if (awards.length === 0) return null;
  return (
    <section aria-labelledby="awards-title">
      <h2 id="awards-title" className="mb-3 font-display text-2xl">
        Awards
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {awards.map((award, i) => {
          const { title, detail } = describeAward(award);
          const you = award.playerId === youId;
          return (
            <li
              key={award.kind}
              style={{ animationDelay: `${300 + i * 150}ms` }}
              className={`flex animate-pop gap-3.5 panel p-4 ${you ? 'border-marigold-line bg-fill' : ''}`}
            >
              <Icon name={ICONS[award.kind]} className="mt-1 size-7 text-muted" />
              <div className="min-w-0">
                <h3 className="font-display text-xl">{title}</h3>
                <p className="mt-1 flex items-center gap-2 text-lg font-extrabold">
                  <Avatar name={award.nickname} className="size-7 text-sm" />
                  {award.nickname}
                  {you && ' (you)'}
                </p>
                <p className="mt-1 text-muted">{detail}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
