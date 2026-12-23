import type { ReactNode } from 'react';

interface StatusScreenProps {
  title: string;
  text: string;
  /** Shows the marquee bulbs running, for waiting states. */
  busy?: boolean;
  children?: ReactNode;
}

export function StatusScreen({ title, text, busy = false, children }: StatusScreenProps) {
  return (
    <main className="mx-auto flex min-h-[80dvh] max-w-lg flex-col justify-center px-4 py-10">
      <div className="stage cut-28 p-6 sm:p-9">
        <div aria-hidden className="mb-6 flex gap-1.5">
          {Array.from({ length: 10 }, (_, i) => (
            <span
              key={i}
              className={`h-2.5 w-4 -skew-x-20 ${busy ? 'animate-chase' : 'bg-stage-deep'}`}
              style={{ animationDelay: `${i * 120}ms` }}
            />
          ))}
        </div>
        <h1 className="font-display text-3xl leading-tight">{title}</h1>
        <p role={busy ? 'status' : undefined} className="mt-3 text-lg text-stage-muted">
          {text}
        </p>
      </div>
      {children && <div className="panel mt-4 flex flex-col gap-4 p-5 sm:p-6">{children}</div>}
    </main>
  );
}
