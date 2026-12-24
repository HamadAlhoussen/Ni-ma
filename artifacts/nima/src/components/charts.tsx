import { useId } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  BatchStatus,
  DayMeals,
  StatusCount,
} from '@workspace/api-client-react';
import { SectionHeading } from '@/components/kit';
import {
  dayLabel,
  formatMeals,
  formatNumber,
  fullDayLabel,
  NO_DATA,
} from '@/lib/format';
import { BATCH_STATUS } from '@/lib/labels';

export function WeeklyMealsChart({
  title,
  description,
  data,
}: {
  title: string;
  description: string;
  data: DayMeals[];
}) {
  const gradient = `meals-${useId().replace(/:/g, '')}`;
  const total = data.reduce((sum, day) => sum + day.meals, 0);
  return (
    <>
      <SectionHeading
        title={title}
        description={description}
        aside={
          <span className="pill bg-leaf tabular-nums">
            الإجمالي: {formatMeals(total)}
          </span>
        }
      />
      <div
        dir="ltr"
        role="img"
        aria-label={`${title}. الإجمالي ${formatMeals(total)}. القيم اليومية في الجدول التالي.`}
        className="mt-6 h-56 w-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 8, right: 24, bottom: 0, left: 0 }}
          >
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#237855" stopOpacity={0.22} />
                <stop offset="100%" stopColor="#237855" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="#DCE5DE"
              strokeDasharray="4 4"
            />
            <XAxis
              dataKey="date"
              tickFormatter={dayLabel}
              tick={{ fill: '#5D6E65', fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: '#DCE5DE' }}
              tickMargin={8}
              minTickGap={4}
            />
            <YAxis
              allowDecimals={false}
              width={44}
              tick={{ fill: '#5D6E65', fontSize: 12 }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: '#C0C9C3' }}
              content={({ active, payload }) => {
                const day = payload?.[0]?.payload as DayMeals | undefined;
                if (!active || !day) return null;
                return (
                  <div
                    dir="rtl"
                    className="rounded-lg border border-line-strong bg-card px-3 py-2 text-xs"
                  >
                    <p className="text-muted-foreground">
                      {fullDayLabel(day.date)}
                    </p>
                    <p className="font-semibold tabular-nums">
                      {formatMeals(day.meals)}
                    </p>
                  </div>
                );
              }}
            />
            <Area
              type="linear"
              dataKey="meals"
              stroke="#124D3B"
              strokeWidth={2.5}
              fill={`url(#${gradient})`}
              dot={{ r: 4, fill: '#FFFFFF', stroke: '#124D3B', strokeWidth: 2.5 }}
              activeDot={{
                r: 5.5,
                fill: '#F4B74F',
                stroke: '#124D3B',
                strokeWidth: 2.5,
              }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 border-t border-border">
        <summary className="flex min-h-11 w-fit cursor-pointer items-center text-[13px] font-semibold text-primary">
          عرض القيم في جدول
        </summary>
        <table className="w-full max-w-md text-right text-[13px]">
          <caption className="sr-only">{title}</caption>
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 font-semibold">
                اليوم
              </th>
              <th scope="col" className="py-2 font-semibold">
                الوجبات
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.map((day) => (
              <tr key={day.date}>
                <td className="py-2">{fullDayLabel(day.date)}</td>
                <td className="py-2 tabular-nums">{formatNumber(day.meals)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

const STATUS_COLORS: Record<BatchStatus, string> = {
  collected: '#124D3B',
  reserved: '#F4B74F',
  available: '#A9CDB0',
  fallback: '#916C2F',
  expired: '#C0C9C3',
  cancelled: '#CC4040',
};

export function StatusDonut({ data }: { data: StatusCount[] }) {
  const total = data.reduce((sum, item) => sum + item.count, 0);
  const collected =
    data.find((item) => item.status === 'collected')?.count ?? 0;
  const percent = (count: number) =>
    total ? `${formatNumber((count / total) * 100)}%` : NO_DATA;
  return (
    <>
      <SectionHeading
        title="توزيع حالات التبرع"
        description={`من إجمالي ${formatNumber(total)} دفعة`}
      />
      {total === 0 ? (
        <p className="my-auto py-10 text-center text-muted-foreground">
          {NO_DATA}
        </p>
      ) : (
        <>
          <div className="relative mx-auto my-4 size-40" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.filter((item) => item.count > 0)}
                  dataKey="count"
                  nameKey="status"
                  innerRadius={52}
                  outerRadius={74}
                  startAngle={90}
                  endAngle={-270}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {data
                    .filter((item) => item.count > 0)
                    .map((item) => (
                      <Cell
                        key={item.status}
                        fill={STATUS_COLORS[item.status]}
                      />
                    ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-xl font-bold tabular-nums">
                {percent(collected)}
              </span>
              <span className="text-xs text-muted-foreground">تم الاستلام</span>
            </span>
          </div>
          <ul className="grid grid-cols-1 gap-x-3 gap-y-1.5 text-[13px] min-[420px]:grid-cols-2">
            {data.map((item) => (
              <li key={item.status} className="flex items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: STATUS_COLORS[item.status] }}
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  {BATCH_STATUS[item.status].label}: {formatNumber(item.count)}{' '}
                  <span className="text-muted-foreground">
                    ({percent(item.count)})
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
