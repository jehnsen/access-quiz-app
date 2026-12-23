import { isSoundOn } from './preferences';

type Note = [frequency: number, startsAt: number, seconds: number];

const EFFECTS = {
  tick: [[880, 0, 0.05]],
  go: [
    [523, 0, 0.09],
    [784, 0.09, 0.16],
  ],
  lock: [[196, 0, 0.14]],
  pop: [[740, 0, 0.035]],
  land: [
    [262, 0, 0.1],
    [392, 0.1, 0.3],
  ],
  correct: [
    [659, 0, 0.09],
    [880, 0.09, 0.09],
    [1319, 0.18, 0.2],
  ],
  wrong: [
    [233, 0, 0.14],
    [175, 0.14, 0.24],
  ],
  fanfare: [
    [523, 0, 0.13],
    [659, 0.13, 0.13],
    [784, 0.26, 0.13],
    [1047, 0.39, 0.4],
  ],
} satisfies Record<string, Note[]>;

export type SoundEffect = keyof typeof EFFECTS;

let context: AudioContext | null = null;

/** Synthesized, so there are no audio files to load. Silent unless turned on. */
export function playSound(effect: SoundEffect): void {
  if (!isSoundOn() || typeof AudioContext === 'undefined') return;
  context ??= new AudioContext();
  const audio = context;
  if (audio.state === 'running') return schedule(audio, effect);
  // After a refresh, browsers hold audio back until the next click or key. By
  // then this effect is old news, so only play it if the wait was short.
  const requestedAt = performance.now();
  void audio.resume().then(() => {
    if (performance.now() - requestedAt < 300) schedule(audio, effect);
  });
}

function schedule(audio: AudioContext, effect: SoundEffect): void {
  const start = audio.currentTime + 0.01;
  for (const [frequency, startsAt, seconds] of EFFECTS[effect]) {
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = frequency;
    volume.gain.setValueAtTime(0.0001, start + startsAt);
    volume.gain.exponentialRampToValueAtTime(0.18, start + startsAt + 0.01);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + startsAt + seconds);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start(start + startsAt);
    oscillator.stop(start + startsAt + seconds + 0.02);
  }
}
