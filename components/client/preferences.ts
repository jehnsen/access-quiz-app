import { useSyncExternalStore } from 'react';
import { readStorage, writeStorage } from './storage';
import { THEME_KEY } from './theme-script';

const SOUND_KEY = 'quizgc:sound';

export type Theme = 'light' | 'dark';

const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of listeners) listener();
};

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Dark unless somebody asked for light here, whatever the system prefers. */
const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

/** Null while rendering on the server, where the theme is unknown. */
export function useTheme(): Theme | null {
  return useSyncExternalStore(subscribe, currentTheme, () => null);
}

export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  writeStorage('local', THEME_KEY, theme);
  notify();
}

export const isSoundOn = (): boolean => readStorage('local', SOUND_KEY) === 'on';

export function useSoundOn(): boolean {
  return useSyncExternalStore(subscribe, isSoundOn, () => false);
}

export function setSoundOn(on: boolean): void {
  writeStorage('local', SOUND_KEY, on ? 'on' : null);
  notify();
}
