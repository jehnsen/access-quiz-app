import type { ReactNode } from 'react';
import { formatSeconds } from '@/lib/game/results';

interface BubbleProps {
  nickname: string;
  text: string;
  responseMs: number;
  correct: boolean;
  points: number;
  streakBonus?: number;
  overruled?: boolean;
  you?: boolean;
  /** Position in the list, for the staggered entrance. */
  order?: number;
  children?: ReactNode;
}

/** One answer, drawn as a chat message. The verdict is an icon and a word, not only a color. */
export function Bubble(props: BubbleProps) {
  const { nickname, text, responseMs, correct, points, streakBonus = 0, overruled, you, order = 0, children } = props;
  return (
    <li className="animate-pop" style={{ animationDelay: `${Math.min(order, 12) * 70}ms` }}>
      <p className="mb-1 flex items-baseline gap-2 pl-1">
        <span className="font-bold">
          {nickname}
          {you && ' (you)'}
        </span>
        <span className="tabular-nums opacity-80">{formatSeconds(responseMs)}</span>
      </p>
      <div
        className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl rounded-tl-sm px-3.5 py-2.5 text-ink ${correct ? 'bg-good-bg' : 'bg-bad-bg'}`}
      >
        <span className="min-w-0 flex-1 text-lg font-semibold">{text}</span>
        <span className={`font-bold ${correct ? 'text-good' : 'text-bad'}`}>
          <span aria-hidden>{correct ? '✓' : '✗'} </span>
          {correct ? `+${points.toLocaleString('en-US')}` : 'Wrong'}
          <span className="sr-only">{correct && ' points, correct'}</span>
        </span>
        {(streakBonus > 0 || overruled || children) && (
          <span className="flex w-full flex-wrap items-center justify-between gap-2">
            <span className="text-sm">
              {[streakBonus > 0 && `Includes ${streakBonus} streak bonus`, overruled && 'Changed by the host']
                .filter(Boolean)
                .join('. ')}
            </span>
            {children}
          </span>
        )}
      </div>
    </li>
  );
}
