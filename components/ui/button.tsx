import Link from 'next/link';
import type { ComponentProps } from 'react';

type Variant = 'primary' | 'quiet' | 'danger';

const BASE =
  'inline-flex min-h-12 items-center justify-center gap-2 cut-10 px-5 text-center font-bold leading-tight ' +
  'transition-[translate,background-color,border-color] duration-100 active:translate-y-px ' +
  'disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-marigold text-on-marigold enabled:hover:bg-marigold-bright [a&]:hover:bg-marigold-bright',
  quiet: 'border border-line bg-raised text-ink enabled:hover:border-ink [a&]:hover:border-ink',
  danger: 'border border-bad bg-bad-bg text-ink enabled:hover:border-ink',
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
