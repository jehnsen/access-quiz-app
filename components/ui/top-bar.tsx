'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { setSoundOn, setTheme, useSoundOn, useTheme } from '@/components/client/preferences';
import { playSound } from '@/components/client/sound';
import { Icon } from './icon';

const ICON_BUTTON = 'grid size-11 shrink-0 place-items-center rounded-md text-muted hover:bg-raised hover:text-ink';

const PAGES = [
  { href: '/', label: 'Play', short: 'Play' },
  { href: '/progress', label: 'Progress', short: 'Progress' },
  { href: '/leaderboard', label: 'Leaderboard', short: 'Top' },
] as const;

function Logo() {
  return (
    <span className="flex shrink-0 items-center gap-2.5">
      <svg aria-hidden viewBox="0 0 32 32" className="size-8">
        <path d="M2 2h22l6 6v22H8l-6-6z" className="fill-stage" />
        <path d="M10 7h14v11l-4 4 3 4h-5l-2-3H8V9z M13 11.5v7h5l2-2v-5z" className="fill-marigold" fillRule="evenodd" />
      </svg>
      <span className="font-display text-xl max-sm:sr-only">QuizGC</span>
    </span>
  );
}

interface TopBarProps {
  /** Links to the other pages. Left out in rooms, where a stray tap would leave the game. */
  nav?: boolean;
  children?: ReactNode;
}

export function TopBar({ nav = false, children }: TopBarProps) {
  const soundOn = useSoundOn();
  const theme = useTheme();
  const pathname = usePathname();
  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  return (
    <header className="border-b border-hairline bg-surface">
      <div className="mx-auto flex min-h-14 w-full max-w-7xl items-center gap-3 px-3 sm:gap-6 sm:px-6">
        <Logo />
        {nav && (
          <nav aria-label="Pages" className="flex self-stretch">
            {PAGES.map(({ href, label, short }) => (
              <Link
                key={href}
                href={href}
                aria-current={pathname === href ? 'page' : undefined}
                className="-mb-px flex items-center border-b-2 border-transparent px-2.5 font-semibold text-muted hover:text-ink aria-[current]:border-marigold-line aria-[current]:text-ink sm:px-4"
              >
                {/* Three links and two buttons must fit a 360px phone. */}
                <span className="sm:hidden">{short}</span>
                <span className="max-sm:hidden">{label}</span>
              </Link>
            ))}
          </nav>
        )}
        <div className="ml-auto flex min-w-0 items-center gap-1">
          {children}
          <button
            type="button"
            className={ICON_BUTTON}
            aria-label="Sound effects"
            aria-pressed={soundOn}
            title={soundOn ? 'Mute sound effects' : 'Turn on sound effects'}
            onClick={() => {
              setSoundOn(!soundOn);
              playSound('go');
            }}
          >
            <Icon name={soundOn ? 'soundOn' : 'soundOff'} />
          </button>
          <button
            type="button"
            className={ICON_BUTTON}
            aria-label={theme ? `Switch to ${nextTheme} mode` : 'Switch color mode'}
            onClick={() => setTheme(nextTheme)}
          >
            <Icon name={theme === 'light' ? 'moon' : 'sun'} />
          </button>
        </div>
      </div>
    </header>
  );
}
