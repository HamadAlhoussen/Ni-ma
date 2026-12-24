import { Link } from 'react-router-dom';
import {
  getGetAdminDashboardQueryKey,
  useGetAdminDashboard,
  type AdminDashboard as AdminData,
  type Batch,
} from '@workspace/api-client-react';
import { ArrowLeft } from 'lucide-react';
import { StatusDonut, WeeklyMealsChart } from '@/components/charts';
import {
  Countdown,
  EmptyState,
  QueryView,
  RecordTable,
  SectionHeading,
  StatusBadge,
  type Column,
} from '@/components/kit';
import { REFRESH_MS, useHashScroll, usePageTitle } from '@/hooks/use-page';
import {
  formatDateTime,
  formatDecimal,
  formatMeals,
  formatNullable,
  formatNumber,
} from '@/lib/format';
import { activityLabel, batchStatus, isOpenBatch, TRANSPORT_TYPES } from '@/lib/labels';

export const QUEUE_COLUMNS: Column<Batch>[] = [
  {
    label: 'المرجع',
    render: (batch) => (
      <bdi className="tabular-nums text-muted-foreground">{batch.id}</bdi>
    ),
  },
  {
    label: 'الدفعة',
    render: (batch) => (
      <>
        <Link
          to={`/admin/batches/${batch.id}`}
          className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
          data-testid={`link-batch-${batch.id}`}
        >
          {batch.title}
        </Link>
        <span className="block text-xs text-muted-foreground">{batch.donorName}</span>
      </>
    ),
  },
  {
    label: 'الجمعية',
    render: (batch) =>
      batch.charityName ?? (
        <span className="text-muted-foreground">لم تُحجز</span>
      ),
  },
  {
    label: 'الوجبات',
    render: (batch) => (
      <span className="tabular-nums">
        {formatNumber(batch.estimatedQuantity)}
      </span>
    ),
  },
  {
    label: 'المتبقي',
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

function mostUrgent(queue: Batch[]): Batch | undefined {
  return queue
    .filter((batch) => batch.status === 'available' && !batch.isSafetyHold)
    .sort(
      (a, b) => Date.parse(a.pickupWindowEnd) - Date.parse(b.pickupWindowEnd),
    )[0];
}

function Overview({ data }: { data: AdminData }) {
  const { kpis, sponsorship } = data;
  const urgent = mostUrgent(data.queue);
  const metrics = [
    ['إجمالي الوجبات المنقذة', formatNumber(kpis.verifiedMeals), 'text-primary'],
    ['المنشآت النشطة الموثقة', formatNumber(data.activeOrgs), ''],
    ['الاستلامات الناجحة', formatNumber(data.successfulPickups), ''],
    ['المتبرعون', formatNumber(data.donorCount), ''],
    ['الجمعيات', formatNumber(data.charityCount), ''],
    ['معدل الإنقاذ', formatNullable(kpis.rescueRate, '%'), 'text-brand-2'],
    ['معدل الإتمام', formatNullable(kpis.completionRate, '%'), 'text-brand-2'],
    [
      'متوسط زمن الاستجابة',
      formatNullable(kpis.avgResponseMinutes, ' د'),
      'text-brand-2',
    ],
  ];
  const alerts = [
    {
      title: 'دفعات معلّقة للسلامة',
      count: data.safetyHolds,
      clear: 'لا دفعات معلّقة',
      danger: true,
    },
    {
      title: 'منشآت بانتظار التوثيق',
      count: data.pendingVerification,
      clear: 'جميع المنشآت موثّقة',
      danger: false,
    },
    {
      title: 'دفعات ملغاة',
      count: kpis.cancelledBatches,
      clear: 'لا دفعات ملغاة',
      danger: false,
    },
  ];

  return (
    <>
      <section
        aria-label="مؤشرات المنصة العامة"
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        {metrics.map(([label, value, color]) => (
          <article key={label} className="panel p-4">
            <p className="text-[13px] text-muted-foreground">{label}</p>
            <p
              className={`mt-2 font-display text-2xl font-bold tabular-nums ${color}`}
            >
              {value}
            </p>
          </article>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-12">
        <section className="panel min-w-0 p-5 sm:p-6 xl:col-span-8">
          <WeeklyMealsChart
            title="حجم التبرعات الأسبوعي"
            description="الوجبات الموثقة من جميع المتبرعين خلال آخر 7 أيام"
            data={data.weeklyMeals}
          />
        </section>
        <section className="panel flex flex-col p-5 sm:p-6 xl:col-span-4">
          <StatusDonut data={data.statusCounts} />
        </section>
      </div>

      {urgent ? (
        <section className="panel p-5 sm:p-6">
          <SectionHeading
            title="الدفعة الأقرب إلى انتهاء المهلة"
            description="متاحة ولم تحجزها أي جمعية بعد"
            aside={<Countdown end={urgent.pickupWindowEnd} words />}
          />
          <div className="mt-5 rounded-lg border border-border bg-background p-5">
            <p className="font-semibold tabular-nums">
              {urgent.title}، {formatMeals(urgent.estimatedQuantity)}
            </p>
            <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-1 text-[13px]">
              {[
                ['المتبرع', urgent.donorName],
                ['العنوان', urgent.locationAddress],
                ['النقل المطلوب', TRANSPORT_TYPES[urgent.requiredTransport]],
              ].map(([label, value]) => (
                <div key={label} className="flex gap-1.5">
                  <dt className="text-muted-foreground">{label}:</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <Link
              to={`/admin/batches/${urgent.id}`}
              className="btn btn-primary mt-4"
              data-testid="link-coordinate-urgent"
            >
              تنسيق الاستلام
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-12">
        <section
          id="queue"
          className="panel min-w-0 overflow-hidden xl:col-span-8"
        >
          <div className="border-b border-border p-5">
            <SectionHeading
              title="التبرعات المفتوحة"
              description="المتاحة والمحجوزة وما يحتاج متابعة"
              aside={
                <Link
                  to="/admin/batches"
                  className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
                  data-testid="link-all-batches"
                >
                  جميع التبرعات
                </Link>
              }
            />
          </div>
          {data.queue.length ? (
            <RecordTable
              caption="التبرعات المفتوحة"
              columns={QUEUE_COLUMNS}
              rows={data.queue}
            />
          ) : (
            <EmptyState
              title="لا تبرعات مفتوحة"
              hint="تظهر الدفعات هنا فور نشرها."
            />
          )}
        </section>
        <section className="panel flex flex-col gap-3 p-5 xl:col-span-4">
          <h2 className="text-xl">تنبيهات الإدارة</h2>
          {alerts.map((alert) => (
            <div
              key={alert.title}
              className={`flex items-center justify-between gap-3 rounded-lg border p-3.5 ${alert.danger && alert.count ? 'border-danger bg-danger-soft text-danger-ink' : 'border-border bg-background'}`}
            >
              <span className="font-semibold">
                {alert.count ? alert.title : alert.clear}
              </span>
              {alert.count ? (
                <span className="font-display text-xl font-bold tabular-nums">
                  {formatNumber(alert.count)}
                </span>
              ) : null}
            </div>
          ))}
          <Link
            to={
              data.pendingVerification
                ? '/admin/organizations?status=unverified'
                : '/admin/organizations'
            }
            className="btn btn-outline"
            data-testid="link-review-organizations"
          >
            {data.pendingVerification
              ? 'مراجعة طلبات التوثيق'
              : 'إدارة المنشآت'}
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>
        </section>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <section id="sponsorship" className="panel overflow-hidden">
          <div className="border-b border-border p-5">
            <SectionHeading
              title="ملخص الرعاية"
              description="الميزانيات النشطة وإجمالي رسوم الخدمة المستحقة بحسب العملة" aside={<Link className="text-sm text-primary" to="/admin/sponsors">إدارة الرعاية</Link>}
            />
          </div>
          <dl className="grid grid-cols-2 divide-x divide-x-reverse divide-border border-b border-border">
            {[
              ['الرعاة النشطون', sponsorship.activeSponsors] as const,
              ['الوجبات الممولة', sponsorship.fundedMeals] as const,
            ].map(([label, value]) => (
              <div key={label} className="p-5">
                <dt className="text-[13px] text-muted-foreground">{label}</dt>
                <dd className="font-display text-2xl font-bold tabular-nums">
                  {formatNumber(value)}
                </dd>
              </div>
            ))}
          </dl>
          {sponsorship.totals.length ? (
            <ul className="divide-y divide-border">
              {sponsorship.totals.map((total) => (
                <li key={total.currency} className="p-5">
                  <p className="mb-2 font-semibold">
                    <bdi>{total.currency}</bdi>
                  </p>
                  <dl className="grid gap-2 text-[13px] sm:grid-cols-3">
                    {[
                      ['الميزانية', total.budget],
                      ['رسوم الخدمة المستحقة', total.accrued],
                      ['المتبقي', total.remaining],
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        className="flex justify-between gap-2 sm:block"
                      >
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="font-semibold tabular-nums">
                          <bdi>{formatDecimal(value)}</bdi>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="لا ميزانيات رعاية مسجّلة" />
          )}
        </section>

        <section id="activity" className="panel overflow-hidden">
          <div className="border-b border-border p-5">
            <SectionHeading
              title="سجل العمليات"
              description="أحدث ما جرى على المنصة"
            />
          </div>
          {data.activity.length ? (
            <ol className="max-h-[420px] divide-y divide-border overflow-y-auto">
              {data.activity.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 px-5 py-3.5"
                  data-testid={`row-activity-${item.id}`}
                >
                  <span className="font-semibold">
                    {activityLabel(item)}{' '}
                    <bdi className="text-xs font-normal tabular-nums text-muted-foreground">
                      رقم {item.entityId}
                    </bdi>
                  </span>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {item.actorName ?? 'إجراء تلقائي'}،{' '}
                    <time dateTime={item.createdAt}>
                      {formatDateTime(item.createdAt)}
                    </time>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState title="لا عمليات مسجّلة بعد" />
          )}
        </section>
      </div>
    </>
  );
}

export default function AdminDashboard() {
  usePageTitle('مركز العمليات والتحكم');
  const dashboard = useGetAdminDashboard({
    query: {
      queryKey: getGetAdminDashboardQueryKey(),
      refetchInterval: REFRESH_MS,
    },
  });
  useHashScroll(Boolean(dashboard.data));
  return (
    <>
      <h1 className="text-2xl wide:sr-only">مركز العمليات والتحكم</h1>
      <QueryView query={dashboard}>
        {(data) => <Overview data={data} />}
      </QueryView>
    </>
  );
}
