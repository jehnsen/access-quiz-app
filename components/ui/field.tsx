import { useId, type ComponentProps, type ReactNode } from 'react';

interface FieldProps extends ComponentProps<'input'> {
  label: string;
  hint?: ReactNode;
  error?: string | null;
}

export function Field({ label, hint, error, className = '', ...props }: FieldProps) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-bold">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className="h-12 w-full rounded-md border border-line bg-field px-3.5 text-lg text-ink placeholder:text-muted hover:border-ink aria-invalid:border-bad"
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1.5 font-semibold text-bad">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1.5 text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

interface ChoiceGroupProps<T extends string | number> {
  legend: string;
  name: string;
  value: T;
  options: readonly { value: T; label: ReactNode; disabled?: boolean }[];
  onChange: (value: T) => void;
  className?: string;
}

/** Native radio buttons drawn as a row of tiles. */
export function ChoiceGroup<T extends string | number>(props: ChoiceGroupProps<T>) {
  const { legend, name, value, options, onChange, className = 'grid-cols-4' } = props;
  return (
    <fieldset>
      <legend className="mb-1.5 font-bold">{legend}</legend>
      <div className={`grid gap-2 ${className}`}>
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-12 items-center rounded-md border border-hairline bg-raised px-3 py-2 font-semibold hover:border-line has-checked:border-marigold-line has-checked:bg-fill has-checked:shadow-[inset_0_0_0_1px_var(--marigold-line)] has-disabled:border-hairline has-disabled:cursor-not-allowed has-disabled:text-muted has-disabled:line-through has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={option.value === value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
