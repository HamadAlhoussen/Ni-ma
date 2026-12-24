const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export function errorStatus(error: unknown): number | null {
  return isRecord(error) && typeof error.status === 'number'
    ? error.status
    : null;
}

export function errorMessage(error: unknown): string {
  if (isRecord(error) && isRecord(error.data)) {
    const message = error.data.error;
    if (typeof message === 'string' && message.trim()) return message;
  }
  if (errorStatus(error) === null) {
    return 'تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة.';
  }
  return 'حدث خطأ في الخادم. أعد المحاولة بعد قليل.';
}
