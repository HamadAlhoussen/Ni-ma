const LOCALE = 'ar-SY-u-nu-latn';
const TZ = 'Asia/Damascus';

export const NO_DATA = 'لا بيانات';

const numberFormat = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 1,
});
const dateFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TZ,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const longDateFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TZ,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TZ,
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
});
const dayKeyFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const weekdayFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: 'UTC',
  weekday: 'long',
});
const calendarDayFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

export const formatNumber = (value: number) => numberFormat.format(value);
export const formatNullable = (value: number | null, suffix = '') =>
  value === null ? NO_DATA : `${formatNumber(value)}${suffix}`;
export const formatDate = (iso: string) => dateFormat.format(new Date(iso));
export const formatDateTime = (iso: string) =>
  dateTimeFormat.format(new Date(iso));
export const formatToday = () => longDateFormat.format(new Date());

/** Pickup window; the date is repeated only when the window crosses midnight. */
export function formatWindow(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  return dayKeyFormat.format(start) === dayKeyFormat.format(end)
    ? `${dateTimeFormat.format(start)} حتى ${timeFormat.format(end)}`
    : `${dateTimeFormat.format(start)} حتى ${dateTimeFormat.format(end)}`;
}

/** Labels for the API's YYYY-MM-DD values, which are already Damascus days. */
export function dayLabel(day: string): string {
  if (day === dayKeyFormat.format(new Date())) return 'اليوم';
  return weekdayFormat.format(new Date(`${day}T12:00:00Z`));
}
export const fullDayLabel = (day: string) =>
  calendarDayFormat.format(new Date(`${day}T12:00:00Z`));

/** Arabic counted noun: 1, 2, 3-10, then 11+. */
export function counted(
  n: number,
  forms: { one: string; two: string; few: string; many: string },
): string {
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  const tail = n % 100;
  const noun = tail >= 3 && tail <= 10 ? forms.few : forms.many;
  return `${formatNumber(n)} ${noun}`;
}

export const formatMeals = (n: number) =>
  counted(n, {
    one: 'وجبة واحدة',
    two: 'وجبتان',
    few: 'وجبات',
    many: 'وجبة',
  });

/** Groups an exact decimal string without converting it to a float. */
export function formatDecimal(value: string): string {
  const [whole = '0', fraction] = value.replace(/(\.\d{2}\d*?)0+$/, '$1').split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction ? `${grouped}.${fraction}` : grouped;
}

export const initial = (name: string) =>
  name
    .replace(/^(مطعم|قاعة|صالة|جمعية|مؤسسة|مخبز|مطبخ|شركة|فندق)\s+/, '')
    .replace(/^ال(?=\S)/, '')
    .trim()
    .charAt(0) || 'ن';

export function assetUrl(path: string): string {
  return /^(https?:)?\/\//.test(path)
    ? path
    : `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;
}

export const safeLink = (url: string | null) =>
  url && /^https?:\/\//i.test(url) ? url : null;
