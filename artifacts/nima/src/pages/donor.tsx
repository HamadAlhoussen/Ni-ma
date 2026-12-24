import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getGetDonorDashboardQueryKey,
  useGetDonorDashboard,
  type Batch,
} from '@workspace/api-client-react';
import { CircleCheck, Clock, Plus, TrendingUp, Utensils } from 'lucide-react';
import { WeeklyMealsChart } from '@/components/charts';
import {
  Countdown,
  EmptyState,
  QueryView,
  RecordTable,
  SectionHeading,
  StatCard,
  StatusBadge,
  type Column,
} from '@/components/kit';
import { REFRESH_MS, useHashScroll, usePageTitle } from '@/hooks/use-page';
import { useAuth } from '@/lib/auth';
import { formatMeals, formatNumber, formatWindow } from '@/lib/format';
import { batchStatus, FOOD_TYPES, isOpenBatch } from '@/lib/labels';

const COLUMNS: Column<Batch>[] = [
  {
    label: 'الدفعة',
    render: (batch) => (
      <>
        <Link
          to={`/donor/batches/${batch.id}`}
          className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
          data-testid={`link-batch-${batch.id}`}
        >
          {batch.title}
        </Link>
        <span className="block text-xs text-muted-foreground">
          {FOOD_TYPES[batch.foodType]}
        </span>
      </>
    ),
  },
  {
    label: 'عدد الوجبات',
    render: (batch) => (
      <span className="tabular-nums">
        {formatMeals(batch.receivedMeals ?? batch.estimatedQuantity)}
        <span className="block text-xs text-muted-foreground">
          {batch.receivedMeals === null ? 'تقديري' : 'موثّق'}
        </span>
      </span>
    ),
  },
  {
    label: 'الجمعية',
    render: (batch) =>
      batch.charityName ?? (
        <span className="text-muted-foreground">
          {batch.status === 'available' ? 'بانتظار الحجز' : 'لا يوجد'}
        </span>
      ),
  },
  {
    label: 'نافذة الاستلام',
    render: (batch) => (
      <span className="text-[13px] tabular-nums text-muted-foreground">
        {formatWindow(batch.pickupWindowStart, batch.pickupWindowEnd)}
      </span>
    ),
  },
  {
    label: 'الوقت المتبقي',
    render: (batch) =>
      isOpenBatch(batch) ? (
        <Countdown end={batch.pickupWindowEnd} />
      ) : (
        <span className="text-[13px] text-muted-foreground">أُغلقت</span>
      ),
  },
  {
    label: 'الحالة',
    render: (batch) => <StatusBadge status={batchStatus(batch)} />,
  },
];

const FILTERS = [
  { id: 'all', label: 'الكل', test: () => true },
  { id: 'open', label: 'نشطة', test: isOpenBatch },
  {
    id: 'collected',
    label: 'تم استلامها',
    test: (batch: Batch) => batch.status === 'collected',
  },
  {
    id: 'closed',
    label: 'منتهية أو ملغاة',
    test: (batch: Batch) =>
      batch.status === 'expired' || batch.status === 'cancelled',
  },
];

export default function DonorDashboard() {
  usePageTitle('لوحة المتبرع');
  const { user } = useAuth();
  const [filterId, setFilterId] = useState('all');
  const dashboard = useGetDonorDashboard({
    query: {
      queryKey: getGetDonorDashboardQueryKey(),
      refetchInterval: REFRESH_MS,
    },
  });
  useHashScroll(Boolean(dashboard.data));
  const filter = FILTERS.find((item) => item.id === filterId) ?? FILTERS[0];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
        <h1 className="text-[28px] leading-[42px] wide:text-[32px]">
          أهلاً بعودتك، {user?.organizationName ?? user?.fullName}
        </h1>
        <p className="mt-1 text-muted-foreground">
          تابع تبرعاتك النشطة والوجبات التي استلمتها الجمعيات.
        </p>
        </div>
        <Link
          to="/donor/new"
          className="btn btn-primary w-full sm:w-auto"
          data-testid="link-new-donation"
        >
          <Plus className="size-4" aria-hidden="true" />
          نشر تبرع
        </Link>
      </div>
      <QueryView query={dashboard}>
        {(data) => {
          const rows = data.batches.filter(filter.test);
          return (
            <>
              <section
                aria-label="إحصائيات التبرع"
                className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-6"
              >
                <StatCard
                  label="إجمالي الوجبات الموثقة"
                  value={data.verifiedMeals}
                  note="العدد المؤكد عند الاستلام"
                  icon={Utensils}
                />
                <StatCard
                  label="التبرعات النشطة"
                  value={data.activeCount}
                  note="دفعات لم تُستلم بعد"
                  icon={Clock}
                  tone="gold"
                />
                <StatCard
                  label="عمليات الاستلام الناجحة"
                  value={data.collectedCount}
                  note="دفعات استلمتها الجمعيات"
                  icon={CircleCheck}
                />
                <StatCard
                  label="متوسط الوجبات لكل استلام"
                  value={
                    data.collectedCount
                      ? data.verifiedMeals / data.collectedCount
                      : null
                  }
                  note="من الدفعات المستلمة"
                  icon={TrendingUp}
                />
              </section>

              <section id="impact" className="panel p-5 sm:p-6">
                <p className="mb-4 font-semibold text-primary">معدل نجاح التبرعات: {data.successRate === null ? "لا توجد بيانات" : `${data.successRate.toFixed(1)}%`}</p>
                <WeeklyMealsChart
                  title="الوجبات المنقذة خلال آخر 7 أيام"
                  description="عدد الوجبات الموثقة يومياً من منشأتك"
                  data={data.weeklyMeals}
                />
              </section>

              <section id="my-donations" className="panel overflow-hidden">
                <div className="border-b border-border p-5 sm:p-6">
                  <SectionHeading
                    title="التبرعات النشطة والأخيرة"
                    description="حالة الحجز والوقت المتبقي للاستلام"
                    aside={
                      <div
                        role="group"
                        aria-label="تصفية التبرعات"
                        className="flex flex-wrap gap-2"
                      >
                        {FILTERS.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            aria-pressed={item.id === filterId}
                            onClick={() => setFilterId(item.id)}
                            className={`min-h-11 rounded-full px-4 text-[13px] font-medium tabular-nums transition-colors ${item.id === filterId ? 'bg-primary text-white' : 'bg-muted hover:bg-leaf'}`}
                            data-testid={`button-filter-${item.id}`}
                          >
                            {item.label} (
                            {formatNumber(
                              data.batches.filter(item.test).length,
                            )}
                            )
                          </button>
                        ))}
                      </div>
                    }
                  />
                </div>
                {rows.length ? (
                  <RecordTable
                    caption="التبرعات النشطة والأخيرة"
                    columns={COLUMNS}
                    rows={rows}
                  />
                ) : data.batches.length ? (
                  <EmptyState
                    title="لا تبرعات ضمن هذا التصنيف"
                    hint="اختر «الكل» لعرض جميع تبرعاتك."
                  />
                ) : (
                  <EmptyState
                    title="لا تبرعات مسجّلة بعد"
                    hint="انشر أول تبرع ليظهر للجمعيات القريبة."
                  />
                )}
              </section>
            </>
          );
        }}
      </QueryView>
    </>
  );
}
