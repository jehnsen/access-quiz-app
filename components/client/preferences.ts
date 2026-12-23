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
  const system = matchMedia('(prefers-color-scheme: dark)');
  system.addEventListener('change', listener);
  return () => {
    listeners.delete(listener);
    system.removeEventListener('change', listener);
  };
}

function currentTheme(): Theme {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === 'light' || chosen === 'dark') return chosen;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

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
