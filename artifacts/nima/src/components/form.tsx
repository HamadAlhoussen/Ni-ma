import type { ReactNode } from 'react';
import type { FieldError } from 'react-hook-form';
import { CircleAlert } from 'lucide-react';
import { z } from 'zod';

export const PHONE = /^\+[1-9][0-9]{7,14}$/;
export const PHONE_ERROR = 'اكتب الرقم بالصيغة الدولية، مثل +963 ثم الرقم دون فراغات';

export const text = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, `الحد الأقصى ${max} حرفاً`);

export const coordinate = (limit: number) =>
  z
    .string()
    .trim()
    .refine(
      (value) => value !== '' && Math.abs(Number(value)) <= limit,
      `أدخل رقماً بين -${limit} و ${limit}`,
    );

export function Field({
  id,
  label,
  error,
  hint,
  wide,
  children,
}: {
  id: string;
  label: string;
  error?: FieldError;
  hint?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${wide ? 'sm:col-span-2' : ''}`}>
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-note`} className="text-[13px] text-danger-ink">
          {error.message}
        </p>
      ) : hint ? (
        <p id={`${id}-note`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  return message ? (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-lg bg-danger-soft p-3 text-danger-ink"
      data-testid="status-form-error"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {message}
    </p>
  ) : null;
}
