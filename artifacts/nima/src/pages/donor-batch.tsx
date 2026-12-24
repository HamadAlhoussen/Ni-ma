import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  getGetBatchQueryKey,
  useCancelBatch,
  useGetBatch,
} from '@workspace/api-client-react';
import {
  batchHeading,
  DetailLayout,
  EventTimeline,
  PageHeader,
  PartiesPanel,
  WhatsappLink,
  whatsappUrl,
} from '@/components/batch-detail';
import { Countdown, QueryView } from '@/components/kit';
import { ReasonDialog } from '@/components/reason-dialog';
import { REFRESH_MS, usePageTitle } from '@/hooks/use-page';
import { isOpenBatch } from '@/lib/labels';

export default function DonorBatch() {
  usePageTitle('تفاصيل التبرع');
  const id = Number(useParams().id);
  const [cancelling, setCancelling] = useState(false);
  const cancel = useCancelBatch();
  const query = useGetBatch(id, {
    query: { queryKey: getGetBatchQueryKey(id), refetchInterval: REFRESH_MS },
  });

  return (
    <>
      <QueryView query={query}>
        {(detail) => (
          <>
            <PageHeader
              back="/donor"
              backLabel="العودة إلى لوحة التحكم"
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
                    <>
                      <PartiesPanel detail={detail} />
                      {detail.claim.status === 'reserved' ? (
                        <WhatsappLink
                          href={whatsappUrl(detail.claim.charityPhone)}
                          primary
                        >
                          مراسلة الجمعية عبر واتساب
                        </WhatsappLink>
                      ) : null}
                    </>
                  ) : detail.batch.status === 'available' ? (
                    <section className="panel p-5 sm:p-6">
                      <h2 className="mb-1 text-xl">بانتظار جمعية</h2>
                      <p className="text-muted-foreground">
                        تظهر بيانات التواصل هنا فور حجز الدفعة.
                      </p>
                    </section>
                  ) : null}
                  <EventTimeline events={detail.events} />
                  {detail.canCancel ? (
                    <button
                      type="button"
                      className="btn btn-danger border border-danger"
                      onClick={() => setCancelling(true)}
                      data-testid="button-cancel-batch"
                    >
                      إلغاء الدفعة
                    </button>
                  ) : null}
                </>
              }
            />
          </>
        )}
      </QueryView>
      {cancelling ? (
        <ReasonDialog
          title="إلغاء الدفعة؟"
          text="ستُسحب الدفعة من الجمعيات ويُلغى أي حجز عليها. لا يمكن التراجع عن الإلغاء."
          confirm="إلغاء الدفعة"
          done="أُلغيت الدفعة"
          onSubmit={(reason) => cancel.mutateAsync({ id, data: { reason } })}
          onClose={() => setCancelling(false)}
        />
      ) : null}
    </>
  );
}
