import { HttpError } from "../lib/http-error";

interface Schema<T> {
  safeParse(value: unknown): { success: true; data: T } | { success: false };
}

/** Validates input with the shared (OpenAPI-generated) Zod schemas. */
export function parse<T>(schema: Schema<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new HttpError(400, "البيانات المدخلة غير صحيحة. تحقّق من الحقول وحاول مجددًا.");
  }
  return result.data;
}

/** Only http(s) links may be stored and rendered. */
export function httpUrlOrNull(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol === "http:" || url.protocol === "https:") return url.toString();
  } catch {
    /* handled below */
  }
  throw new HttpError(400, "الرابط يجب أن يبدأ بـ http أو https.");
}
