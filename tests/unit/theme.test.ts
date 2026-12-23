import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** axe skips text on gradients, so the palette is measured here instead, at both ends of each gradient. */
const css = readFileSync('app/globals.css', 'utf8');

function color(name: string, mode: 'light' | 'dark'): string {
  const value = new RegExp(`--${name}: ([^;]+);`).exec(css)?.[1] ?? '';
  const [first, second] = value.match(/#[0-9a-f]{6}/g) ?? [];
  if (!first) throw new Error(`No color --${name}`);
  return mode === 'dark' ? (second ?? first) : first;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const TEXT: [text: string, backgrounds: string[]][] = [
  ['ink', ['bg', 'glow', 'surface', 'raised', 'sunken', 'field', 'fill', 'ion-bg', 'good-bg', 'bad-bg']],
  ['muted', ['bg', 'glow', 'surface', 'raised', 'sunken', 'field', 'fill', 'ion-bg', 'good-bg']],
  ['stage-ink', ['stage', 'stage-to', 'stage-deep']],
  ['stage-muted', ['stage', 'stage-to']],
  ['marigold', ['stage', 'stage-to', 'stage-deep']],
  ['on-marigold', ['marigold-from', 'marigold-to', 'silver', 'bronze']],
  ['good', ['surface', 'good-bg', 'fill']],
  ['bad', ['surface', 'fill']],
  ['ion', ['surface', 'ion-bg']],
];
/** Large text, icons and the edges of controls. */
const SHAPES: [shape: string, backgrounds: string[]][] = [
  ['hot', ['stage', 'stage-to']],
  ['line', ['surface', 'raised', 'field', 'bg']],
  ['marigold-line', ['surface', 'fill', 'bg']],
  ['focus', ['bg', 'glow', 'surface', 'raised', 'fill']],
  ['ion', ['ion-bg']],
  ['ion-from', ['ion-bg']],
];

describe.each(['light', 'dark'] as const)('%s palette', (mode) => {
  const cases = [
    ...TEXT.flatMap(([name, backgrounds]) => backgrounds.map((on) => [name, on, 4.5] as const)),
    ...SHAPES.flatMap(([name, backgrounds]) => backgrounds.map((on) => [name, on, 3] as const)),
  ];
  it.each(cases)('%s on %s has at least %d:1', (name, on, minimum) => {
    expect(contrast(color(name, mode), color(on, mode))).toBeGreaterThanOrEqual(minimum);
  });
});
