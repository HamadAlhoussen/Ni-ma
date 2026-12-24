import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type {
  Activity,
  Batch,
  BatchDetail,
  Checklist,
  ClaimInfo,
  TransportType,
} from '@workspace/api-client-react';
import {
  ArrowRight,
  Bike,
  Car,
  Info,
  MapPin,
  MessageCircle,
  ShieldAlert,
  Snowflake,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import { StatusBadge } from '@/components/kit';
import {
  assetUrl,
  formatDateTime,
  formatMeals,
  formatWindow,
  safeLink,
} from '@/lib/format';
import {
  activityLabel,
  batchStatus,
  CLAIM_STATUS,
  FOOD_TYPES,
  SOURCES,
  TRANSPORT_TYPES,
  type Status,
} from '@/lib/labels';

export const TRANSPORT_ICONS: Record<TransportType, LucideIcon> = {
  bicycle: Bike,
  car: Car,
  van: Truck,
  refrigerated: Snowflake,
};

export const batchImage = (batch: Pick<Batch, 'imageUrl' | 'foodType'>) =>
  assetUrl(
    batch.imageUrl ??
      (batch.foodType === 'bakery'
        ? 'images/food-bakery.jpg'
        : 'images/food-meals.jpg'),
  );

export const whatsappUrl = (phone: string) =>
  `https://wa.me/${phone.replace(/\D/g, '')}`;

export function PageHeader({
  back,
  backLabel,
  title,
  subtitle,
  status,
  aside,
}: {
  back: string;
  backLabel: string;
  title: string;
  subtitle?: string;
  status?: Status;
  aside?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <Link
          to={back}
          className="mb-1 inline-flex min-h-11 items-center gap-2 text-[13px] font-semibold text-muted-foreground hover:text-primary"
          data-testid="link-back"
        >
          <ArrowRight className="size-4" aria-hidden="true" />
          {backLabel}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[28px] leading-[42px] [overflow-wrap:anywhere] wide:text-[32px]">
            {title}
          </h1>
          {status ? <StatusBadge status={status} /> : null}
        </div>
        {subtitle ? (
          <p className="mt-1 text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      {aside}
    </div>
  );
}

export const batchHeading = ({ batch }: BatchDetail) => ({
  title: batch.title,
  subtitle: `الدفعة رقم ${batch.id}، ${batch.donorName}`,
  status: batchStatus(batch),
});

export function InfoBox({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-background p-3.5 [overflow-wrap:anywhere]">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

function FoodPanel({ detail }: { detail: BatchDetail }) {
  const { batch } = detail;
  return (
    <article className="panel grid overflow-hidden md:grid-cols-12">
      <img
        src={batchImage(batch)}
        alt={batch.imageUrl ? `صورة ${batch.title}` : ''}
        className="h-56 w-full bg-leaf object-cover md:col-span-5 md:h-full md:max-h-[380px]"
      />
      <div className="flex flex-col gap-4 p-5 sm:p-6 md:col-span-7">
        <h2 className="text-xl">تفاصيل الدفعة الغذائية</h2>
        {detail.description ? (
          <p className="whitespace-pre-line text-muted-foreground [overflow-wrap:anywhere]">
            {detail.description}
          </p>
        ) : null}
        <dl className="grid grid-cols-2 gap-4 border-t border-border pt-4">
          {[
            ['الكمية التقديرية', formatMeals(batch.estimatedQuantity)],
            ...(batch.receivedMeals === null
              ? []
              : [['الكمية الموثقة', formatMeals(batch.receivedMeals)]]),
            ['نوع الطعام', FOOD_TYPES[batch.foodType]],
            ['النقل المطلوب', TRANSPORT_TYPES[batch.requiredTransport]],
            ['وقت النشر', formatDateTime(batch.publishedAt)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </article>
  );
}

function PickupPanel({ detail }: { detail: BatchDetail }) {
  const map = safeLink(detail.mapUrl);
  return (
    <article className="panel flex flex-col gap-4 p-5 sm:p-6">
      <h2 className="text-xl">عنوان وتعليمات الاستلام</h2>
      <dl className="grid gap-4 md:grid-cols-2">
        <InfoBox label="العنوان">{detail.batch.locationAddress}</InfoBox>
        <InfoBox label="نافذة الاستلام">
          {formatWindow(
            detail.batch.pickupWindowStart,
            detail.batch.pickupWindowEnd,
          )}
        </InfoBox>
      </dl>
      <p className="flex items-start gap-2 rounded-lg bg-leaf px-4 py-2.5 text-[13px] text-primary">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        ترسل الجمعية فريق النقل الخاص بها بعد تأكيد الحجز، وتستلم الدفعة كاملة
        ضمن الموعد.
      </p>
      {map ? (
        <a
          href={map}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-outline self-start"
          data-testid="link-map"
        >
          <MapPin className="size-4" aria-hidden="true" />
          فتح الموقع على خرائط Google
          <span className="sr-only">(نافذة جديدة)</span>
        </a>
      ) : null}
    </article>
  );
}

function SafetyPanel({ checklist }: { checklist: Checklist }) {
  return (
    <article className="panel flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl">معلومات سلامة الغذاء</h2>
        <span className="pill bg-leaf text-primary">
          أكّد المتبرع أنه لم يُقدَّم
        </span>
      </div>
      <dl className="grid gap-4 sm:grid-cols-2">
        <InfoBox label="وقت التحضير">
          {checklist.prepTime ? formatDateTime(checklist.prepTime) : 'غير محدد'}
        </InfoBox>
        <InfoBox label="طريقة الحفظ">{checklist.storageMethod}</InfoBox>
        <InfoBox label="حالة التغليف">{checklist.packagingCondition}</InfoBox>
        <InfoBox label="مسببات الحساسية">
          {checklist.allergensUnknown
            ? 'غير معروفة'
            : checklist.allergens || 'غير محددة'}
        </InfoBox>
      </dl>
      <p className="text-xs tabular-nums text-muted-foreground">
        أُكّدت قائمة السلامة في {formatDateTime(checklist.confirmedAt)}
      </p>
    </article>
  );
}

export function EventTimeline({ events }: { events: Activity[] }) {
  const sorted = [...events].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  );
  return (
    <section className="panel p-5 sm:p-6">
      <h2 className="mb-4 text-xl">مراحل الدفعة</h2>
      {sorted.length ? (
        <ol>
          {sorted.map((event, index) => (
            <li
              key={event.id}
              className="relative pb-5 pr-7 last:pb-0"
              data-testid={`row-event-${event.id}`}
            >
              {index < sorted.length - 1 ? (
                <span
                  className="absolute bottom-0 right-[5px] top-3 w-0.5 bg-border"
                  aria-hidden="true"
                />
              ) : null}
              <span
                className={`absolute right-0 top-1.5 size-3 rounded-full ${index === sorted.length - 1 ? 'bg-gold' : 'bg-primary'}`}
                aria-hidden="true"
              />
              <p className="font-semibold">{activityLabel(event)}</p>
              <p className="text-xs tabular-nums text-muted-foreground">
                <time dateTime={event.createdAt}>
                  {formatDateTime(event.createdAt)}
                </time>
                ، {event.actorName ?? 'إجراء تلقائي'}
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-muted-foreground">لا أحداث مسجّلة بعد.</p>
      )}
    </section>
  );
}

/** Safety hold and cancellation reasons, always spelled out. */
export function BatchAlerts({ detail }: { detail: BatchDetail }) {
  const alerts: [string, string | null][] = [];
  if (detail.batch.isSafetyHold)
    alerts.push([
      'الدفعة معلّقة بانتظار مراجعة السلامة',
      detail.safetyHoldReason,
    ]);
  if (detail.batch.status === 'cancelled')
    alerts.push(['أُلغيت هذه الدفعة', detail.cancelReason]);
  return alerts.map(([title, reason]) => (
    <div
      key={title}
      className="flex items-start gap-3 rounded-xl border border-danger bg-danger-soft p-4 text-danger-ink"
    >
      <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="[overflow-wrap:anywhere]">
        <p className="font-semibold">{title}</p>
        {reason ? <p>السبب: {reason}</p> : null}
      </div>
    </div>
  ));
}

export function WhatsappLink({
  href,
  children,
  primary = false,
}: {
  href: string;
  children: ReactNode;
  primary?: boolean;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`btn ${primary ? 'btn-primary' : 'btn-outline'}`}
      data-testid="link-whatsapp"
    >
      <MessageCircle className="size-4" aria-hidden="true" />
      {children}
      <span className="sr-only">(نافذة جديدة)</span>
    </a>
  );
}

export function PhoneLink({ phone }: { phone: string }) {
  return (
    <a
      href={`tel:${phone}`}
      className="inline-flex min-h-11 items-center tabular-nums text-primary hover:underline"
      data-testid="link-phone"
    >
      <bdi dir="ltr">{phone}</bdi>
    </a>
  );
}

function PartyBox({
  label,
  name,
  children,
}: {
  label: string;
  name: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-background p-3.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-semibold [overflow-wrap:anywhere]">{name}</p>
      {children}
    </div>
  );
}

export function PartiesPanel({ detail }: { detail: BatchDetail }) {
  const { claim } = detail;
  return (
    <section className="panel flex flex-col gap-4 p-5 sm:p-6">
      <h2 className="text-xl">بيانات الجهات</h2>
      <PartyBox label="المتبرع" name={detail.batch.donorName}>
        {detail.coordinatorPhone ? (
          <PhoneLink phone={detail.coordinatorPhone} />
        ) : null}
      </PartyBox>
      {claim ? <CharityBox claim={claim} /> : null}
    </section>
  );
}

function CharityBox({ claim }: { claim: ClaimInfo }) {
  return (
    <PartyBox label="الجمعية" name={claim.charityName}>
      <p className="text-[13px] text-muted-foreground">
        جهة الاتصال: {claim.charityContact}
      </p>
      <PhoneLink phone={claim.charityPhone} />
      <dl className="flex flex-col gap-1.5 border-t border-border pt-3 text-[13px]">
        {[
          [
            'المركبة',
            `${TRANSPORT_TYPES[claim.vehicleType]}، ${formatMeals(claim.vehicleCapacity)}`,
          ],
          ['طريقة الحجز', SOURCES[claim.source]],
          ['وقت الحجز', formatDateTime(claim.reservedAt)],
          ['مهلة الحجز', formatDateTime(claim.expiresAt)],
          ...(claim.releaseReason
            ? [['سبب التحرير', claim.releaseReason]]
            : []),
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd className="text-end tabular-nums [overflow-wrap:anywhere]">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-3">
        <StatusBadge status={CLAIM_STATUS[claim.status]} />
      </div>
    </PartyBox>
  );
}

/** Main detail column with a side column for parties, actions and history. */
export function DetailLayout({
  detail,
  lead,
  side,
}: {
  detail: BatchDetail;
  lead?: ReactNode;
  side: ReactNode;
}) {
  return (
    <>
      <BatchAlerts detail={detail} />
      <div className="grid items-start gap-6 xl:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 xl:col-span-8">
          {lead}
          <FoodPanel detail={detail} />
          <PickupPanel detail={detail} />
          <SafetyPanel checklist={detail.checklist} />
        </div>
        <aside className="flex min-w-0 flex-col gap-6 xl:col-span-4">
          {side}
        </aside>
      </div>
    </>
  );
}
