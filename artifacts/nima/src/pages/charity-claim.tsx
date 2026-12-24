import {Pickup,Success,Evidence} from "@/components/pickup";
import { useParams } from 'react-router-dom';
import {
  getGetClaimQueryKey,
  useGetClaim,
  useReleaseClaim,
  type BatchDetail,
  type ClaimInfo,
} from '@workspace/api-client-react';
import { Check, Timer } from 'lucide-react';
import {
  DetailLayout,
  EventTimeline,
  PageHeader,
  PartiesPanel,
  WhatsappLink,
  whatsappUrl,
} from '@/components/batch-detail';
import { EmptyState, QueryView } from '@/components/kit';
import { ReleaseActions } from '@/components/reason-dialog';
import { REFRESH_MS, useNow, usePageTitle } from '@/hooks/use-page';
import { formatDateTime } from '@/lib/format';
import { CLAIM_STATUS } from '@/lib/labels';

const pad = (value: number) => String(value).padStart(2, '0');

function ClaimTimer({ claim, now }: { claim: ClaimInfo; now: number }) {
  const seconds = Math.max(
    0,
    Math.floor((Date.parse(claim.expiresAt) - now) / 1000),
  );
  return (
    <div className="flex items-center gap-3 rounded-xl border border-danger bg-danger-soft px-5 py-3 text-danger-ink">
      <Timer className="size-6 shrink-0" aria-hidden="true" />
      <div>
        <p className="text-xs">الوقت المتبقي للاستلام</p>
        <p
          className="font-display text-2xl font-bold tabular-nums"
          data-testid="text-claim-countdown"
        >
          <bdi dir="ltr">
            {pad(Math.floor(seconds / 60))}:{pad(seconds % 60)}
          </bdi>
        </p>
        <p className="text-xs tabular-nums">
          تنتهي المهلة في {formatDateTime(claim.expiresAt)}
        </p>
      </div>
    </div>
  );
}

/** The four stages of a live or completed reservation. */
function Stages({ detail, claim }: { detail: BatchDetail; claim: ClaimInfo }) {
  const collected = claim.status === 'collected';
  const stages = [
    { label: 'تم النشر', note: formatDateTime(detail.batch.publishedAt) },
    { label: 'تم الحجز', note: formatDateTime(claim.reservedAt) },
    {
      label: 'بانتظار الاستلام',
      note: collected ? 'اكتمل' : 'أرسلوا الفريق ضمن المهلة',
    },
    { label: 'تم الاستلام', note: collected ? 'موثّق' : 'لم يتم بعد' },
  ];
  const currentIndex = collected ? 4 : 2;
  return (
    <section aria-label="مراحل الحجز" className="panel p-5 sm:p-6">
      <ol className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-4">
        {stages.map((stage, index) => {
          const complete = index < currentIndex;
          return (
            <li
              key={stage.label}
              aria-current={index === currentIndex ? 'step' : undefined}
            >
              <div className="mb-2 flex items-center gap-2">
                <span
                  className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${complete ? 'bg-primary text-white' : index === currentIndex ? 'bg-gold text-gold-ink' : 'bg-muted text-muted-foreground'}`}
                >
                  {complete ? (
                    <Check className="size-4" aria-label="مكتمل" />
                  ) : (
                    index + 1
                  )}
                </span>
                {index < stages.length - 1 ? (
                  <span
                    className={`h-1 flex-1 rounded-full ${complete ? 'bg-primary' : 'bg-border'}`}
                    aria-hidden="true"
                  />
                ) : null}
              </div>
              <p className="text-[13px] font-semibold">{stage.label}</p>
              <p className="text-xs tabular-nums text-muted-foreground">
                {stage.note}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function ClaimView({ detail, claim }: { detail: BatchDetail; claim: ClaimInfo }) {
  const now = useNow(1000);
  const release = useReleaseClaim();
  const timeUp = Date.parse(claim.expiresAt) <= now;
  const active = claim.status === 'reserved' && !timeUp;
  return (
    <>
      <PageHeader
        back="/charity#reservations"
        backLabel="العودة إلى حجوزاتي"
        title={`تفاصيل الحجز ${claim.id}`}
        subtitle={`${detail.batch.title}، ${detail.batch.donorName}`}
        status={CLAIM_STATUS[claim.status]}
        aside={active ? <ClaimTimer claim={claim} now={now} /> : undefined}
      />
      {claim.status === 'reserved' && timeUp ? (
        <p
          role="status"
          className="rounded-lg bg-warning-soft p-4 text-warning-ink"
        >
          انتهت مهلة الحجز في {formatDateTime(claim.expiresAt)}. لا ترسلوا الفريق
          قبل التواصل مع الإدارة.
        </p>
      ) : null}
      {active || claim.status === 'collected' ? (
        <Stages detail={detail} claim={claim} />
      ) : null}
      {claim.status === "collected" && detail.batch.receivedMeals ? <><Success meals={detail.batch.receivedMeals} id={detail.batch.id}/><Evidence claim={claim}/></> : null}
      <DetailLayout
        lead={active ? <Pickup key={claim.id} claim={claim} detail={detail}/> : undefined}
        detail={detail}
        side={
          <>
            <PartiesPanel detail={detail} />
            {active ? (
              <section className="panel flex flex-col gap-3 p-5 sm:p-6">
                <h2 className="text-xl">الإجراءات</h2>
                {detail.coordinatorPhone ? (
                  <WhatsappLink
                    href={whatsappUrl(detail.coordinatorPhone)}
                    primary
                  >
                    التواصل مع المنسق عبر واتساب
                  </WhatsappLink>
                ) : null}
                <ReleaseActions
                  onRelease={(data) =>
                    release.mutateAsync({ id: claim.id, data })
                  }
                />
              </section>
            ) : null}
            {detail.events.length ? (
              <EventTimeline events={detail.events} />
            ) : null}
          </>
        }
      />
    </>
  );
}

export default function CharityClaim() {
  usePageTitle('تفاصيل الحجز');
  const id = Number(useParams().id);
  const query = useGetClaim(id, {
    query: { queryKey: getGetClaimQueryKey(id), refetchInterval: REFRESH_MS },
  });
  return (
    <QueryView query={query}>
      {(detail) =>
        detail.claim ? (
          <ClaimView detail={detail} claim={detail.claim} />
        ) : (
          <div className="panel">
            <EmptyState title="لا توجد بيانات لهذا الحجز" />
          </div>
        )
      }
    </QueryView>
  );
}
