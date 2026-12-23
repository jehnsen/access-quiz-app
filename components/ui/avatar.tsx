/** Marigold, blue, green and coral mean something here, so avatars avoid them. */
const COLORS = ['#b9a4f2', '#ee9fc6', '#e3d08c', '#86c5c9', '#b3cc7f', '#d6a78f', '#d3dedd', '#93aee8'] as const;

function colorFor(name: string): string {
  let hash = 0x811c9dc5;
  for (const character of name) hash = Math.imul(hash ^ character.codePointAt(0)!, 0x01000193);
  return COLORS[(hash >>> 16) % COLORS.length]!;
}

/** Decorative: the nickname always stands next to it. */
export function Avatar({ name, className = 'size-8 text-base' }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center cut-8 font-display leading-none text-on-marigold ${className}`}
      style={{ background: colorFor(name) }}
    >
      {[...name][0]?.toUpperCase()}
    </span>
  );
}
