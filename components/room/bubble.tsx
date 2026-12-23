import type { ReactNode } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { formatSeconds } from '@/lib/game/results';

interface BubbleProps {
  nickname: string;
  text: string;
  responseMs: number;
  correct: boolean;
  points: number;
  streakBonus?: number;
  overruled?: boolean;
  /** Spelled nearly right. Shown on wrong answers only. */
  close?: boolean;
  you?: boolean;
  /** Position in the list, for the staggered entrance. */
  order?: number;
  children?: ReactNode;
}

/** One player's answer. The verdict is an icon and a word, not only a color. */
export function Bubble(props: BubbleProps) {
  const { nickname, text, responseMs, correct, points, streakBonus = 0, overruled, close, you, order = 0, children } = props;
  return (
    <li
      className={`animate-pop rounded-md border p-3 text-ink ${correct ? 'border-good bg-good-bg' : 'border-hairline bg-surface'}`}
      style={{ animationDelay: `${Math.min(order, 12) * 70}ms` }}
    >
      <div className="flex items-center gap-2.5">
        <Avatar name={nickname} className="size-7 text-sm" />
        <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
          <span className="font-bold">
            {nickname}
            {you && ' (you)'}
          </span>
          <span className="text-sm text-muted tabular-nums">{formatSeconds(responseMs)}</span>
        </p>
        <span className={`font-bold tabular-nums ${correct ? 'text-good' : 'text-bad'}`}>
          <span aria-hidden>{correct ? '✓' : '✗'} </span>
          {correct ? `+${points.toLocaleString('en-US')}` : 'Wrong'}
          <span className="sr-only">{correct && ' points, correct'}</span>
        </span>
      </div>
      <p className="mt-1.5 flex flex-wrap items-baseline gap-x-3 text-xl font-bold">
        {text}
        {close && !correct && <span className="text-sm font-bold tracking-wide text-bad uppercase">So close</span>}
      </p>
      {(streakBonus > 0 || overruled || children) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-muted">
            {[streakBonus > 0 && `Includes ${streakBonus} streak bonus`, overruled && 'Changed by the host']
              .filter(Boolean)
              .join('. ')}
          </span>
          {children}
        </div>
      )}
    </li>
  );
}
