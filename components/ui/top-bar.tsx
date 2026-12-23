'use client';

import type { ReactNode } from 'react';
import { setSoundOn, setTheme, useSoundOn, useTheme } from '@/components/client/preferences';
import { playSound } from '@/components/client/sound';

const ICON_BUTTON = 'grid size-11 shrink-0 place-items-center rounded-lg text-ink hover:bg-sunken';

function Icon({ path }: { path: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-6 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  );
}

const SPEAKER = 'M11 5 6 9H3v6h3l5 4z';
const SOUND_ON = `${SPEAKER} M15.5 9a4 4 0 0 1 0 6 M18.5 6.5a8 8 0 0 1 0 11`;
const SOUND_OFF = `${SPEAKER} M16 9.5l5 5 M21 9.5l-5 5`;
const SUN = 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.4 1.4 M17.6 17.6 19 19 M19 5l-1.4 1.4 M6.4 17.6 5 19';
const MOON = 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z';

export function TopBar({ children }: { children?: ReactNode }) {
  const soundOn = useSoundOn();
  const theme = useTheme();
  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  return (
    <header className="mx-auto flex w-full max-w-7xl items-center gap-2 px-4 py-2.5 sm:px-6">
      <span className="shrink-0 font-display text-lg sm:text-xl">QuizGC</span>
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
          <Icon path={soundOn ? SOUND_ON : SOUND_OFF} />
        </button>
        <button
          type="button"
          className={ICON_BUTTON}
          aria-label={theme ? `Switch to ${nextTheme} mode` : 'Switch color mode'}
          onClick={() => setTheme(nextTheme)}
        >
          <Icon path={theme === 'dark' ? SUN : MOON} />
        </button>
      </div>
    </header>
  );
}
