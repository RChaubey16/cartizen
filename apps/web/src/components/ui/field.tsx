import { CircleAlert } from 'lucide-react';
import { type ComponentProps, type ReactNode, useId } from 'react';
import { cn } from '@/lib/cn';

/** The look shared by every text field. */
export const inputClass =
  'h-12 w-full min-w-0 rounded-md border border-input bg-background px-4 text-base placeholder:text-muted-foreground hover:border-foreground read-only:bg-secondary read-only:text-muted-foreground disabled:bg-secondary disabled:text-muted-foreground aria-invalid:border-destructive aria-invalid:outline-destructive';

/**
 * An error message under a field.
 *
 * @param props - The id that the field points to, and the message.
 * @returns The message with its icon.
 */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="flex items-start gap-1.5 text-sm font-medium text-destructive">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      {children}
    </p>
  );
}

type FieldProps = ComponentProps<'input'> & {
  label: string;
  hint?: ReactNode;
  error?: string | undefined;
  /** Shown inside the field before the text, e.g. "₹". */
  prefix?: string;
  wrapperClassName?: string;
};

/**
 * A labelled text field with a hint or an error below it.
 *
 * @param props - Label, hint, error and the usual input attributes.
 * @returns The field.
 */
export function Field({
  label,
  hint,
  error,
  prefix,
  className,
  wrapperClassName,
  id: givenId,
  ...props
}: FieldProps) {
  const generatedId = useId();
  const id = givenId ?? generatedId;
  const noteId = `${id}-note`;
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', wrapperClassName)}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        {prefix && (
          <span
            aria-hidden
            className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
          >
            {prefix}
          </span>
        )}
        <input
          id={id}
          {...props}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? noteId : undefined}
          className={cn(inputClass, prefix && 'pl-8', className)}
        />
      </div>
      {error ? (
        <FieldError id={noteId}>{error}</FieldError>
      ) : (
        hint && (
          <p id={noteId} className="text-sm text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
