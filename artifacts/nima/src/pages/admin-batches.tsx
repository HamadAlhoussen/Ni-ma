import { useSearchParams } from 'react-router-dom';
import {
  getListAllBatchesQueryKey,
  useListAllBatches,
  type Batch,
} from '@workspace/api-client-react';
import { Search } from 'lucide-react';
import {
  EmptyState,
  QueryView,
  RecordTable,
  Skeleton,
} from '@/components/kit';
import { REFRESH_MS, usePageTitle } from '@/hooks/use-page';
import { counted } from '@/lib/format';
import { BATCH_STATUS } from '@/lib/labels';
import { QUEUE_COLUMNS } from '@/pages/admin';

export default function AdminBatches() {
  usePageTitle('إدارة التبرعات');
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const status = params.get('status') ?? '';
  const query = useListAllBatches({
    query: {
      queryKey: getListAllBatchesQueryKey(),
      refetchInterval: REFRESH_MS,
    },
  });
  const setParam = (key: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  const matches = (batch: Batch) => {
    if (status === 'hold' ? !batch.isSafetyHold : status && batch.status !== status)
      return false;
    const needle = search.trim().toLowerCase();
    return (
      !needle ||
      [
        String(batch.id),
        batch.title,
        batch.donorName,
        batch.charityName ?? '',
        batch.locationAddress,
      ].some((value) => value.toLowerCase().includes(needle))
    );
  };

  return (
    <>
      <div>
        <h1 className="text-[28px] leading-[42px]">إدارة التبرعات</h1>
        <p className="mt-1 text-muted-foreground">
          افتح أي دفعة لتنسيق الاستلام أو مراجعة سلامتها.
        </p>
      </div>
      <section
        aria-label="البحث والتصفية"
        className="panel grid gap-3 p-4 lg:grid-cols-[2fr_1fr]"
      >
        <div className="relative">
          <Search
            className="pointer-events-none absolute right-3.5 top-3.5 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="البحث في التبرعات"
            placeholder="ابحث بالمرجع أو الدفعة أو الجهة أو العنوان"
            className="field pr-10"
            value={search}
            onChange={(event) => setParam('q', event.target.value)}
            data-testid="input-search"
          />
        </div>
        <select
          aria-label="الحالة"
          className="field"
          value={status}
          onChange={(event) => setParam('status', event.target.value)}
          data-testid="select-status"
        >
          <option value="">الحالة: الكل</option>
          <option value="hold">معلّق للسلامة</option>
          {Object.entries(BATCH_STATUS).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </section>
      <QueryView query={query} skeleton={<Skeleton className="h-96" />}>
        {(data) => {
          const rows = data.filter(matches);
          return (
            <section className="panel overflow-hidden">
              {rows.length ? (
                <>
                  <p
                    role="status"
                    className="border-b border-border px-5 py-3.5 text-[13px] tabular-nums text-muted-foreground"
                  >
                    {counted(rows.length, {
                      one: 'دفعة واحدة',
                      two: 'دفعتان',
                      few: 'دفعات',
                      many: 'دفعة',
                    })}
                  </p>
                  <RecordTable
                    caption="جميع التبرعات"
                    columns={QUEUE_COLUMNS}
                    rows={rows}
                  />
                </>
              ) : data.length ? (
                <EmptyState
                  title="لا تبرعات تطابق البحث"
                  action={
                    <button
                      type="button"
                      className="btn btn-outline mt-2"
                      onClick={() => setParams({}, { replace: true })}
                      data-testid="button-clear-search"
                    >
                      مسح البحث والتصفية
                    </button>
                  }
                />
              ) : (
                <EmptyState
                  title="لا تبرعات بعد"
                  hint="تظهر الدفعات هنا فور أن ينشرها المتبرعون."
                />
              )}
            </section>
          );
        }}
      </QueryView>
    </>
  );
}
