import {Evidence} from "@/components/pickup";
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  getGetBatchQueryKey,
  useAdminReleaseClaim,
  useCancelBatch,
  useClearSafetyHold,
  useGetBatch,
} from '@workspace/api-client-react';
import {
  batchHeading,
  DetailLayout,
  EventTimeline,
  PageHeader,
  PartiesPanel,
} from '@/components/batch-detail';
import { CoordinationPanel } from '@/components/coordination';
import { Countdown, QueryView } from '@/components/kit';
import { ReasonDialog, ReleaseActions } from '@/components/reason-dialog';
import { REFRESH_MS, usePageTitle } from '@/hooks/use-page';
import { isOpenBatch } from '@/lib/labels';

export default function AdminBatch() {
  usePageTitle('تنسيق الدفعة');
  const id = Number(useParams().id);
  const [dialog, setDialog] = useState<'cancel' | 'clear' | null>(null);
  const cancel = useCancelBatch();
  const clear = useClearSafetyHold();
  const release = useAdminReleaseClaim();
  const query = useGetBatch(id, {
    query: { queryKey: getGetBatchQueryKey(id), refetchInterval: REFRESH_MS },
  });

  return (
    <>
      <QueryView query={query}>
        {(detail) => {
          const { batch, claim } = detail;
          const reserved = claim?.status === 'reserved';
          return (
            <>
              <PageHeader
                back="/admin/batches"
                backLabel="العودة إلى التبرعات"
                {...batchHeading(detail)}
                aside={
                  isOpenBatch(batch) ? (
                    <Countdown end={batch.pickupWindowEnd} words />
                  ) : undefined
                }
              />
              <DetailLayout
                detail={detail}
                lead={<CoordinationPanel key={batch.id} detail={detail} />}
                side={
                  <>
                    {batch.isSafetyHold || reserved || detail.canCancel ? (
                      <section className="panel flex flex-col gap-3 p-5 sm:p-6">
                        <h2 className="text-xl">الإجراءات</h2>
                        {batch.isSafetyHold ? (
                          <button
                            type="button"
                            className="btn btn-primary w-full"
                            onClick={() => setDialog('clear')}
                            data-testid="button-clear-hold"
                          >
                            رفع تعليق السلامة
                          </button>
                        ) : null}
                        {reserved ? (
                          <ReleaseActions
                            onRelease={(data) =>
                              release.mutateAsync({ id: claim.id, data })
                            }
                          />
                        ) : null}
                        {detail.canCancel ? (
                          <button
                            type="button"
                            className="btn btn-danger w-full"
                            onClick={() => setDialog('cancel')}
                            data-testid="button-cancel-batch"
                          >
                            إلغاء الدفعة نهائياً
                          </button>
                        ) : null}
                      </section>
                    ) : null}
                    {claim?.status === "collected" ? <Evidence claim={claim}/> : null}
                    <PartiesPanel detail={detail} />
                    <EventTimeline events={detail.events} />
                  </>
                }
              />
            </>
          );
        }}
      </QueryView>
      {dialog === 'cancel' ? (
        <ReasonDialog
          key="cancel"
          title="إلغاء الدفعة؟"
          text="ستُسحب الدفعة ويُلغى أي حجز عليها. لا يمكن التراجع عن الإلغاء."
          confirm="إلغاء الدفعة"
          done="أُلغيت الدفعة"
          onSubmit={(reason) => cancel.mutateAsync({ id, data: { reason } })}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === 'clear' ? (
        <ReasonDialog
          key="clear"
          title="رفع تعليق السلامة؟"
          text="ارفع التعليق فقط بعد التحقق من سلامة الطعام. قد تعود الدفعة متاحة للحجز."
          label="نتيجة المراجعة"
          confirm="رفع التعليق"
          done="رُفع تعليق السلامة"
          danger={false}
          onSubmit={(reason) => clear.mutateAsync({ id, data: { reason } })}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}
