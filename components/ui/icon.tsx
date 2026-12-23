/** Angular line icons on a 24-unit grid, drawn for this app. */
const PATHS = {
  soundOn: 'M11 5 6 9H3v6h3l5 4z M15.5 9a4 4 0 0 1 0 6 M18.5 6.5a8 8 0 0 1 0 11',
  soundOff: 'M11 5 6 9H3v6h3l5 4z M16 9.5l5 5 M21 9.5l-5 5',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.4 1.4 M17.6 17.6 19 19 M19 5l-1.4 1.4 M6.4 17.6 5 19',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z',
  trophy: 'M7 3h10v7l-3 4h-4l-3-4z M7 5H3v3l4 3 M17 5h4v3l-4 3 M12 14v4 M7 21h10 M9 21l1-3h4l1 3',
  diamond: 'M7 4h10l4 5-9 11L3 9z M3 9h18 M9 9l3 11 3-11 M9 9l1.5-5 M15 9l-1.5-5',
  flame: 'M12 2l5 7 2 5-2 5-5 3-5-3-2-5 3-4 2 2z M12 13l2 3-2 3-2-3z',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
  compass: 'M8 3h8l5 5v8l-5 5H8l-5-5V8z M16 8l-2.5 5.5L8 16l2.5-5.5z',
  peaks: 'M2 20 9 6l4 7 2-3 7 10z M7 10l2 2 2-2',
  calendar: 'M4 5h16v15H4z M4 10h16 M8 3v4 M16 3v4 M9 15l2 2 4-4',
  book: 'M12 6 9 4H3v14h6l3 2 3-2h6V4h-6z M12 6v14',
  lock: 'M5 11h14v10H5z M8 11V7l2-3h4l2 3v4',
  check: 'M4 12l5 6L20 6',
  leave: 'M14 4H5v16h9 M10 12h11 M17 8l4 4-4 4',
  hourglass: 'M6 3h12 M6 21h12 M7 3v3l5 6-5 6v3 M17 3v3l-5 6 5 6v3',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 12h.01',
  megaphone: 'M3 10v4h4l9 5V5l-9 5z M7 14l1 6h3l-1-5 M19 9a4 4 0 0 1 0 6',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = 'size-6' }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`shrink-0 fill-none stroke-current ${className}`}
      strokeWidth="2"
      strokeLinecap="square"
      strokeLinejoin="miter"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
