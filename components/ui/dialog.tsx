'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}

/** Native modal dialog: focus trap, Escape and background inertness come free. */
export function Dialog({ title, onClose, children, wide = false }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={`m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-lg border border-hairline bg-surface p-5 text-ink sm:p-7 ${wide ? 'max-w-3xl' : 'max-w-md'}`}
    >
      <h2 id={titleId} className="mb-3 font-display text-2xl">
        {title}
      </h2>
      {children}
    </dialog>
  );
}
