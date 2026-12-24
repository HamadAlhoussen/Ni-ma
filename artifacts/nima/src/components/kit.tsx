import type { ReactNode } from 'react';
import {
  CircleAlert,
  Inbox,
  RefreshCw,
  ShieldAlert,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import { useIsCompact, useNow } from '@/hooks/use-page';
import { errorMessage, errorStatus } from '@/lib/errors';
import { formatNumber, NO_DATA } from '@/lib/format';
import type { Status, Tone } from '@/lib/labels';

const TONES: Record<Tone, string> = {
  green: 'bg-leaf text-primary',
  done: 'border border-line-strong bg-leaf text-primary',
  gold: 'bg-warning-soft text-warning-ink',
  red: 'bg-danger-soft text-danger-ink',
  gray: 'bg-muted text-muted-foreground',
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`pill ${TONES[status.tone]}`} data-testid="status-label">
      {status.label}
    </span>
  );
}

export function StatCard({
  label,
  value,
  note,
  icon: Icon,
  tone = 'green',
}: {
  label: string;
  value: number | null;
  note?: string;
  icon: LucideIcon;
  tone?: 'green' | 'gold';
}) {
  return (
    <article className="panel flex flex-col gap-3 p-5 wide:p-6">
      <div className="flex items-start justify-between gap-3">
        <span className="text-[13px] text-muted-foreground">{label}</span>
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${TONES[tone]}`}
        >
          <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
      </div>
      <div>
        <p
          className={`font-display font-bold tabular-nums ${value === null ? 'text-xl text-muted-foreground' : 'text-[32px] leading-[42px]'}`}
        >
          {value === null ? NO_DATA : formatNumber(value)}
        </p>
        {note ? (
          <p className="mt-1 text-xs text-muted-foreground">{note}</p>
        ) : null}
      </div>
    </article>
  );
}

export function SectionHeading({
  title,
  description,
  aside,
}: {
  title: string;
  description?: string;
  aside?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 className="text-xl leading-7">{title}</h2>
        {description ? (
          <p className="text-[13px] text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {aside}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <span className="mb-1 flex size-11 items-center justify-center rounded-lg bg-leaf text-primary">
        <Inbox className="size-5" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <p className="font-semibold">{title}</p>
      {hint ? (
        <p className="max-w-sm text-[13px] text-muted-foreground">{hint}</p>
      ) : null}
      {action}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      className={`rounded-xl bg-muted motion-safe:animate-pulse ${className}`}
    />
  );
}

export function DashboardSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-8">
      <span className="sr-only">جارٍ تحميل البيانات</span>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-36" />
        ))}
      </div>
      <Skeleton className="h-80" />
      <Skeleton className="h-64" />
    </div>
  );
}

export function ErrorNotice({
  error,
  onRetry,
  isRetrying,
}: {
  error: unknown;
  onRetry: () => void;
  isRetrying?: boolean;
}) {
  const forbidden = errorStatus(error) === 403;
  const Icon = forbidden ? ShieldAlert : CircleAlert;
  return (
    <div
      role="alert"
      className="panel flex flex-col items-start gap-4 p-8"
      data-testid="status-error"
    >
      <span
        className={`flex size-12 items-center justify-center rounded-lg ${forbidden ? TONES.gold : TONES.red}`}
      >
        <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div>
        <h2 className="text-xl">
          {forbidden ? 'الوصول غير متاح حالياً' : 'تعذّر تحميل البيانات'}
        </h2>
        <p className="mt-1 max-w-prose text-muted-foreground">
          {errorMessage(error)}
        </p>
      </div>
      <button
        type="button"
        className="btn btn-outline"
        onClick={onRetry}
        disabled={isRetrying}
        data-testid="button-retry"
      >
        <RefreshCw className="size-4" aria-hidden="true" />
        {forbidden ? 'التحقق مجدداً' : 'إعادة المحاولة'}
      </button>
    </div>
  );
}

interface QueryLike<T> {
  data: T | undefined;
  error: unknown;
  isFetching: boolean;
  refetch: () => unknown;
}

/** Loading, error and populated states; stale data stays visible on a failed refresh. */
export function QueryView<T>({
  query,
  skeleton = <DashboardSkeleton />,
  children,
}: {
  query: QueryLike<T>;
  skeleton?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  const { data, error, isFetching } = query;
  const retry = () => void query.refetch();
  if (error && (data === undefined || errorStatus(error) === 403)) {
    return (
      <ErrorNotice error={error} onRetry={retry} isRetrying={isFetching} />
    );
  }
  if (data === undefined) return skeleton;
  return (
    <>
      {error ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-warning-soft px-4 py-2 text-warning-ink"
        >
          <span>تعذّر تحديث البيانات، والمعروض هو آخر نسخة محمّلة.</span>
          <button
            type="button"
            className="min-h-11 font-semibold underline"
            onClick={retry}
            data-testid="button-refresh"
          >
            إعادة المحاولة
          </button>
        </div>
      ) : null}
      {children(data)}
    </>
  );
}

export interface Column<T> {
  label: string;
  render: (row: T) => ReactNode;
}

/** A table on wide screens and labeled record cards at 850px and below. */
export function RecordTable<T extends { id: number }>({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: Column<T>[];
  rows: T[];
}) {
  const compact = useIsCompact();
  if (compact) {
    return (
      <ul aria-label={caption} className="divide-y divide-border">
        {rows.map((row) => (
          <li key={row.id} className="p-5" data-testid={`row-record-${row.id}`}>
            <dl className="flex flex-col gap-2.5">
              {columns.map((column) => (
                <div
                  key={column.label}
                  className="flex items-center justify-between gap-4"
                >
                  <dt className="shrink-0 text-xs text-muted-foreground">
                    {column.label}
                  </dt>
                  <dd className="min-w-0 text-end [overflow-wrap:anywhere]">
                    {column.render(row)}
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-right">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-border bg-muted">
          <tr>
            {columns.map((column) => (
              <th
                key={column.label}
                scope="col"
                className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold text-muted-foreground"
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr
              key={row.id}
              className="transition-colors hover:bg-background"
              data-testid={`row-record-${row.id}`}
            >
              {columns.map((column) => (
                <td key={column.label} className="px-5 py-4">
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

function remainingWords(minutes: number): string {
  if (minutes < 1) return 'أقل من دقيقة';
  if (minutes < 60) return `متبقي ${minutes} د`;
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return `متبقي ${Math.floor(hours / 24)} ي و ${hours % 24} س`;
  return `متبقي ${hours} س و ${minutes % 60} د`;
}

export function Countdown({
  end,
  words = false,
}: {
  end: string;
  words?: boolean;
}) {
  const now = useNow(1000);
  const seconds = Math.max(
    0,
    Math.floor((new Date(end).getTime() - now) / 1000),
  );
  const minutes = Math.floor(seconds / 60);
  const color =
    seconds === 0
      ? 'bg-muted text-muted-foreground'
      : minutes < 30
        ? words
          ? 'bg-danger text-white'
          : 'bg-danger-soft text-danger-ink'
        : minutes < 60
          ? 'bg-warning-soft text-warning-ink'
          : 'bg-leaf text-primary';
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 text-xs font-semibold tabular-nums ${words ? 'rounded-full' : 'rounded'} ${color}`}
    >
      <Timer className="size-3.5" aria-hidden="true" />
      {seconds === 0 ? (
        'انتهت المهلة'
      ) : words ? (
        remainingWords(minutes)
      ) : (
        <bdi dir="ltr">
          {pad(Math.floor(minutes / 60))}:{pad(minutes % 60)}:
          {pad(seconds % 60)}
        </bdi>
      )}
    </span>
  );
}
