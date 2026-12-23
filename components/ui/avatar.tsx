/** Gold, aqua, green and coral mean something here, so avatars avoid them. */
const COLORS = ['#c2a5ff', '#ff9fd0', '#f3dd8a', '#7fd6d2', '#bfdc7c', '#f0b295', '#dfe6fa', '#93b4ff'] as const;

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
