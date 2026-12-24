import { useState } from 'react';
import {
  getGetCharityDashboardQueryKey,
  useGetCharityDashboard,
  type Batch,
  type Claim,
  type TransportType,
} from '@workspace/api-client-react';
import {
  Bike,
  CalendarClock,
  Car,
  CircleCheck,
  Clock,
  MapPin,
  Package,
  Snowflake,
  Truck,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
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
import { OrgMark } from '@/components/brand';
import { REFRESH_MS, useHashScroll, usePageTitle } from '@/hooks/use-page';
import {
  assetUrl,
  formatDateTime,
  formatMeals,
  formatNumber,
  formatWindow,
  NO_DATA,
} from '@/lib/format';
import {
  CLAIM_STATUS,
  FOOD_TYPES,
  TRANSPORT_TYPES,
  vehicleStatus,
} from '@/lib/labels';

const TRANSPORT_ICONS: Record<TransportType, LucideIcon> = {
  bicycle: Bike,
  car: Car,
  van: Truck,
  refrigerated: Snowflake,
};

function BatchCard({ batch }: { batch: Batch }) {
  const TransportIcon = TRANSPORT_ICONS[batch.requiredTransport];
  const fallback =
    batch.foodType === 'bakery'
      ? 'images/food-bakery.jpg'
      : 'images/food-meals.jpg';
  return (
    <article
      className="panel flex flex-col overflow-hidden transition-colors duration-150 hover:border-primary"
      data-testid={`card-batch-${batch.id}`}
    >
      <div className="relative">
        <img
          src={assetUrl(batch.imageUrl ?? fallback)}
          alt=""
          loading="lazy"
          className="h-48 w-full bg-leaf object-cover"
        />
        <span className="absolute right-3 top-3">
          <Countdown end={batch.pickupWindowEnd} words />
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2.5 text-[13px] font-semibold">
            <OrgMark name={batch.donorName} className="size-8 text-sm" />
            {batch.donorName}
          </span>
          <StatusBadge
            status={
              batch.requiredTransport === 'refrigerated'
                ? { label: 'يتطلب مركبة مبردة', tone: 'gold' }
                : { label: 'مؤهل للاستلام', tone: 'green' }
            }
          />
        </div>
        <div>
          <h3 className="text-xl">{batch.title}</h3>
          <p className="mt-1 text-[13px] tabular-nums text-muted-foreground">
            {formatMeals(batch.estimatedQuantity)}، {FOOD_TYPES[batch.foodType]}
          </p>
        </div>
        <ul className="mt-auto grid grid-cols-2 gap-3 border-t border-border pt-3 text-[13px] text-muted-foreground">
          <li className="flex items-start gap-1.5">
            <MapPin
              className="mt-0.5 size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span>
              <span className="sr-only">المسافة: </span>
              {batch.distanceKm === null
                ? NO_DATA
                : `${formatNumber(batch.distanceKm)} كم`}
              <span className="block text-xs [overflow-wrap:anywhere]">
                {batch.locationAddress}
              </span>
            </span>
          </li>
          <li className="flex items-start gap-1.5">
            <TransportIcon
              className="mt-0.5 size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span>
              {TRANSPORT_TYPES[batch.requiredTransport]}
              <span className="block text-xs">النقل المطلوب</span>
            </span>
          </li>
          <li className="col-span-2 flex items-start gap-1.5 tabular-nums">
            <CalendarClock
              className="mt-0.5 size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span>
              <span className="sr-only">نافذة الاستلام: </span>
              {formatWindow(batch.pickupWindowStart, batch.pickupWindowEnd)}
            </span>
          </li>
        </ul>
      </div>
    </article>
  );
}

const CLAIM_COLUMNS: Column<Claim>[] = [
  {
    label: 'الدفعة',
    render: (claim) => (
      <span className="font-semibold">{claim.batchTitle}</span>
    ),
  },
  { label: 'المتبرع', render: (claim) => claim.donorName },
  {
    label: 'وقت الحجز',
    render: (claim) => (
      <span className="tabular-nums">{formatDateTime(claim.reservedAt)}</span>
    ),
  },
  {
    label: 'مهلة الاستلام',
    render: (claim) =>
      claim.status === 'reserved' ? (
        <Countdown end={claim.expiresAt} />
      ) : (
        <span className="tabular-nums text-muted-foreground">
          {formatDateTime(claim.expiresAt)}
        </span>
      ),
  },
  {
    label: 'الوجبات المستلمة',
    render: (claim) => (
      <span className="tabular-nums">
        {claim.receivedMeals === null
          ? claim.status === 'reserved'
            ? 'لم تُستلم بعد'
            : NO_DATA
          : formatMeals(claim.receivedMeals)}
      </span>
    ),
  },
  {
    label: 'الحالة',
    render: (claim) => <StatusBadge status={CLAIM_STATUS[claim.status]} />,
  },
];

const NO_FILTERS = { food: 'all', size: 'all', transport: 'all', sort: 'time' };

const SELECTS: {
  key: keyof typeof NO_FILTERS;
  label: string;
  options: [string, string][];
}[] = [
  {
    key: 'food',
    label: 'نوع الطعام',
    options: [['all', 'نوع الطعام: الكل'], ...Object.entries(FOOD_TYPES)],
  },
  {
    key: 'size',
    label: 'الكمية',
    options: [
      ['all', 'الكمية: جميع الأحجام'],
      ['small', 'أقل من 30 وجبة'],
      ['medium', '30 إلى 80 وجبة'],
      ['large', 'أكثر من 80 وجبة'],
    ],
  },
  {
    key: 'transport',
    label: 'وسيلة النقل',
    options: [['all', 'وسيلة النقل: الكل'], ...Object.entries(TRANSPORT_TYPES)],
  },
  {
    key: 'sort',
    label: 'الترتيب',
    options: [
      ['time', 'الترتيب: الأقل وقتاً أولاً'],
      ['distance', 'الترتيب: الأقرب مسافة'],
    ],
  },
];

function applyFilters(batches: Batch[], filters: typeof NO_FILTERS): Batch[] {
  return batches
    .filter(({ foodType, requiredTransport, estimatedQuantity: n }) => {
      if (filters.food !== 'all' && foodType !== filters.food) return false;
      if (
        filters.transport !== 'all' &&
        requiredTransport !== filters.transport
      )
        return false;
      if (filters.size === 'small') return n < 30;
      if (filters.size === 'medium') return n >= 30 && n <= 80;
      if (filters.size === 'large') return n > 80;
      return true;
    })
    .sort((a, b) =>
      filters.sort === 'distance'
        ? (a.distanceKm ?? Number.MAX_VALUE) - (b.distanceKm ?? Number.MAX_VALUE)
        : Date.parse(a.pickupWindowEnd) - Date.parse(b.pickupWindowEnd),
    );
}

export default function CharityDashboard() {
  usePageTitle('لوحة الجمعية');
  const [filters, setFilters] = useState(NO_FILTERS);
  const dashboard = useGetCharityDashboard({
    query: {
      queryKey: getGetCharityDashboardQueryKey(),
      refetchInterval: REFRESH_MS,
    },
  });
  useHashScroll(Boolean(dashboard.data));

  return (
    <>
      <div>
        <h1 className="text-[28px] leading-[42px] wide:text-[32px]">
          التبرعات الغذائية المتاحة
        </h1>
        <p className="mt-1 text-muted-foreground">
          دفعات تناسب موقع جمعيتك ووسائل النقل المتوفرة لديكم.
        </p>
      </div>
      <QueryView query={dashboard}>
        {(data) => {
          const batches = applyFilters(data.eligibleBatches, filters);
          return (
            <>
              <section
                aria-label="إحصائيات الجمعية"
                className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-6"
              >
                <StatCard
                  label="التبرعات المتاحة"
                  value={data.eligibleBatches.length}
                  icon={Package}
                />
                <StatCard
                  label="الحجوزات النشطة"
                  value={
                    data.claims.filter((claim) => claim.status === 'reserved')
                      .length
                  }
                  icon={Clock}
                  tone="gold"
                />
                <StatCard
                  label="الوجبات المستلمة"
                  value={data.collectedMeals}
                  icon={Utensils}
                />
                <StatCard
                  label="عمليات الاستلام الناجحة"
                  value={data.collectedCount}
                  icon={CircleCheck}
                />
              </section>

              {data.eligibleBatches.length ? (
                <>
                  <section
                    aria-label="تصفية التبرعات"
                    className="panel grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4"
                  >
                    {SELECTS.map((select) => (
                      <select
                        key={select.key}
                        aria-label={select.label}
                        className="field"
                        value={filters[select.key]}
                        onChange={(event) =>
                          setFilters((current) => ({
                            ...current,
                            [select.key]: event.target.value,
                          }))
                        }
                        data-testid={`select-${select.key}`}
                      >
                        {select.options.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    ))}
                  </section>
                  {batches.length ? (
                    <section aria-label="بطاقات التبرعات المتاحة">
                      <h2 className="sr-only">الدفعات المؤهلة</h2>
                      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                        {batches.map((batch) => (
                          <BatchCard key={batch.id} batch={batch} />
                        ))}
                      </div>
                    </section>
                  ) : (
                    <div className="panel">
                      <EmptyState
                        title="لا دفعات تطابق التصفية"
                        action={
                          <button
                            type="button"
                            className="btn btn-outline mt-2"
                            onClick={() => setFilters(NO_FILTERS)}
                            data-testid="button-clear-filters"
                          >
                            مسح التصفية
                          </button>
                        }
                      />
                    </div>
                  )}
                </>
              ) : (
                <div className="panel">
                  <EmptyState
                    title="لا دفعات مؤهلة الآن"
                    hint="تتحدث القائمة تلقائياً عند نشر دفعة تناسب موقعكم ووسائل نقلكم."
                  />
                </div>
              )}

              <section id="reservations" className="panel overflow-hidden">
                <div className="border-b border-border p-5 sm:p-6">
                  <SectionHeading
                    title="حجوزاتي وسجل الاستلام"
                    description="الحجوزات النشطة والسابقة"
                  />
                </div>
                {data.claims.length ? (
                  <RecordTable
                    caption="حجوزات الجمعية"
                    columns={CLAIM_COLUMNS}
                    rows={data.claims}
                  />
                ) : (
                  <EmptyState
                    title="لا حجوزات بعد"
                    hint="ستظهر هنا حجوزات جمعيتك ومهلة استلام كل منها."
                  />
                )}
              </section>

              <div className="grid gap-6 xl:grid-cols-12">
                <section
                  id="impact"
                  className="panel min-w-0 p-5 sm:p-6 xl:col-span-8"
                >
                  <WeeklyMealsChart
                    title="الوجبات المستلمة خلال آخر 7 أيام"
                    description="العدد الموثق يومياً عند الاستلام"
                    data={data.weeklyMeals}
                  />
                </section>
                <section
                  id="vehicles"
                  className="panel overflow-hidden xl:col-span-4"
                >
                  <div className="border-b border-border p-5">
                    <SectionHeading
                      title="وسائل النقل"
                      description="المركبات المسجّلة لجمعيتك"
                    />
                  </div>
                  {data.vehicles.length ? (
                    <ul className="divide-y divide-border">
                      {data.vehicles.map((vehicle) => {
                        const Icon = TRANSPORT_ICONS[vehicle.transportType];
                        return (
                          <li
                            key={vehicle.id}
                            className="flex items-center gap-3 px-5 py-4"
                            data-testid={`row-vehicle-${vehicle.id}`}
                          >
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-leaf text-primary">
                              <Icon
                                className="size-5"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold">
                                {TRANSPORT_TYPES[vehicle.transportType]}
                              </span>
                              <span className="text-xs tabular-nums text-muted-foreground">
                                السعة: {formatMeals(vehicle.capacity)}
                              </span>
                            </span>
                            <StatusBadge status={vehicleStatus(vehicle)} />
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <EmptyState title="لا وسائل نقل مسجّلة" />
                  )}
                </section>
              </div>
            </>
          );
        }}
      </QueryView>
    </>
  );
}
