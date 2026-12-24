import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  getGetBatchQueryKey,
  useGetBatch,
  type BatchDetail,
} from '@workspace/api-client-react';
import {
  batchHeading,
  DetailLayout,
  EventTimeline,
  PageHeader,
  PartiesPanel,
} from '@/components/batch-detail';
import { Countdown, QueryView } from '@/components/kit';
import { ReserveDialog } from '@/components/reserve-dialog';
import { REFRESH_MS, useNow, usePageTitle } from '@/hooks/use-page';
import { formatDateTime } from '@/lib/format';
import { isOpenBatch } from '@/lib/labels';

function ReservePanel({
  detail,
  onReserve,
}: {
  detail: BatchDetail;
  onReserve: () => void;
}) {
  const now = useNow(1000);
  const { batch } = detail;
  const upcoming =
    isOpenBatch(batch) && Date.parse(batch.pickupWindowStart) > now;
  const canReserve =
    detail.canReserve && !upcoming && Date.parse(batch.pickupWindowEnd) > now;
  return (
    <section className="panel flex flex-col gap-3 p-5 sm:p-6">
      <h2 className="text-xl">حجز الدفعة</h2>
      {canReserve ? (
        <>
          <p className="text-muted-foreground">
            تُحجز الدفعة كاملة لجمعية واحدة ووسيلة نقل واحدة.
          </p>
          <button
            type="button"
            className="btn btn-primary w-full"
            onClick={onReserve}
            data-testid="button-reserve"
          >
            حجز الدفعة كاملة
          </button>
        </>
      ) : (
        <p className="rounded-lg bg-warning-soft p-4 tabular-nums text-warning-ink">
          {upcoming
            ? `يُفتح الحجز في ${formatDateTime(batch.pickupWindowStart)}.`
            : (detail.reserveBlockedReason ?? 'لا يمكن حجز هذه الدفعة حالياً.')}
        </p>
      )}
    </section>
  );
}

export default function CharityBatch() {
  usePageTitle('تفاصيل الدفعة');
  const id = Number(useParams().id);
  const [reserving, setReserving] = useState(false);
  const query = useGetBatch(id, {
    query: { queryKey: getGetBatchQueryKey(id), refetchInterval: REFRESH_MS },
  });
  return (
    <>
      <QueryView query={query}>
        {(detail) => (
          <>
            <PageHeader
              back="/charity"
              backLabel="العودة إلى التبرعات المتاحة"
              {...batchHeading(detail)}
              aside={
                isOpenBatch(detail.batch) ? (
                  <Countdown end={detail.batch.pickupWindowEnd} words />
                ) : undefined
              }
            />
            <DetailLayout
              detail={detail}
              side={
                <>
                  {detail.claim ? (
                    <Link
                      to={`/charity/claims/${detail.claim.id}`}
                      className="btn btn-primary"
                      data-testid="link-open-claim"
                    >
                      عرض تفاصيل حجزنا
                    </Link>
                  ) : null}
                  {detail.claim?.status === 'reserved' ||
                  detail.claim?.status === 'collected' ? null : (
                    <ReservePanel
                      detail={detail}
                      onReserve={() => setReserving(true)}
                    />
                  )}
                  <PartiesPanel detail={detail} />
                  {detail.events.length ? (
                    <EventTimeline events={detail.events} />
                  ) : null}
                </>
              }
            />
          </>
        )}
      </QueryView>
      {reserving ? (
        <ReserveDialog batchId={id} onClose={() => setReserving(false)} />
      ) : null}
    </>
  );
}
