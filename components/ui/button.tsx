import Link from 'next/link';
import type { ComponentProps } from 'react';

type Variant = 'primary' | 'quiet' | 'danger';

const BASE =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 text-center font-bold leading-tight ' +
  'transition-[translate,box-shadow] duration-100 active:translate-y-0.5 ' +
  'disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-marigold text-on-marigold shadow-[inset_0_-4px_0_var(--marigold-deep)] active:shadow-[inset_0_-2px_0_var(--marigold-deep)]',
  quiet: 'bg-surface text-ink shadow-[inset_0_0_0_2px_var(--line)]',
  danger: 'bg-bad-bg text-ink shadow-[inset_0_0_0_2px_var(--bad)]',
};

function classes(variant: Variant, className: string): string {
  return `${BASE} ${VARIANTS[variant]} ${className}`;
}

interface ButtonProps extends ComponentProps<'button'> {
  variant?: Variant;
}

export function Button({ variant = 'primary', className = '', type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={classes(variant, className)} {...props} />;
}

interface ButtonLinkProps extends ComponentProps<typeof Link> {
  variant?: Variant;
}

export function ButtonLink({ variant = 'primary', className = '', ...props }: ButtonLinkProps) {
  return <Link className={classes(variant, className)} {...props} />;
}
