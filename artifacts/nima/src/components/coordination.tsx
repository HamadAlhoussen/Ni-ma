import { useState } from 'react';
import {
  getGetCoordinationQueryKey,
  useGetCoordination,
  useRecordAcceptance,
  useStartBackupOutreach,
  type AcceptanceInputSource,
  type BatchDetail,
  type Candidate,
  type CoordinationOutreachStage,
  type WhatsappMessage,
} from '@workspace/api-client-react';
import { Copy, Info } from 'lucide-react';
import { toast } from 'sonner';
import { PhoneLink, WhatsappLink } from '@/components/batch-detail';
import { FormError } from '@/components/form';
import {
  EmptyState,
  QueryView,
  SectionHeading,
  Skeleton,
  StatusBadge,
} from '@/components/kit';
import { Modal } from '@/components/modal';
import { CheckRow, VehiclePicker } from '@/components/reserve-dialog';
import { REFRESH_MS } from '@/hooks/use-page';
import { useSyncBatch } from '@/hooks/use-sync-batch';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatNumber } from '@/lib/format';
import type { Status } from '@/lib/labels';

const STAGES: Record<CoordinationOutreachStage, Status> = {
  not_started: { label: 'لم يبدأ التواصل', tone: 'gray' },
  nearest_two: { label: 'التواصل مع أقرب جمعيتين', tone: 'gold' },
  all_eligible: { label: 'التواصل مع جميع المؤهلين', tone: 'gold' },
  backup: { label: 'التواصل مع جمعية احتياطية', tone: 'gold' },
  stopped: { label: 'توقف التواصل', tone: 'gray' },
};

function MessagePreview({
  message,
  action,
}: {
  message: WhatsappMessage;
  action: string;
}) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      toast.success('نُسخت الرسالة');
    } catch {
      toast.error('تعذّر النسخ التلقائي. حدّد النص وانسخه يدوياً.');
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <p className="max-h-64 select-text overflow-y-auto whitespace-pre-line rounded-lg border border-border bg-card p-4 text-[13px] [overflow-wrap:anywhere]">
        {message.text}
      </p>
      <div className="flex flex-wrap gap-3">
        <WhatsappLink href={message.url}>{action}</WhatsappLink>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => void copy()}
          data-testid="button-copy-message"
        >
          <Copy className="size-4" aria-hidden="true" />
          نسخ النص
        </button>
      </div>
    </div>
  );
}

function AcceptanceDialog({
  batchId,
  candidate,
  isEligible,
  onClose,
}: {
  batchId: number;
  candidate: Candidate;
  isEligible: boolean;
  onClose: () => void;
}) {
  const record = useRecordAcceptance();
  const { apply, refresh } = useSyncBatch();
  const [vehicleId, setVehicleId] = useState<number | null>(null);
  const [source, setSource] = useState<AcceptanceInputSource | null>(null);
  const [teamConfirmed, setTeamConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const vehicle = candidate.vehicles.some((item) => item.id === vehicleId)
    ? vehicleId
    : null;

  const submit = async () => {
    if (vehicle === null || source === null) return;
    setError(null);
    try {
      await apply(
        await record.mutateAsync({
          id: batchId,
          data: {
            charityId: candidate.charityId,
            vehicleId: vehicle,
            source,
            teamConfirmed,
          },
        }),
      );
      toast.success('سُجّلت الموافقة وتأكد الحجز');
      onClose();
    } catch (failure) {
      setError(errorMessage(failure));
      refresh();
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !record.isPending) onClose();
      }}
      title="تسجيل موافقة الجمعية"
      description={candidate.name}
      size="max-w-lg"
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <p>سجّل الموافقة فقط بعد أن تؤكدها الجمعية صراحةً.</p>
        {isEligible ? null : (
          <p className="rounded-lg bg-warning-soft p-3 text-warning-ink">
            لم تعد هذه الجمعية ضمن المؤهلين للدفعة.
          </p>
        )}
        <VehiclePicker
          vehicles={candidate.vehicles}
          value={vehicle}
          onChange={setVehicleId}
        />
        <fieldset>
          <legend className="mb-2 font-semibold">كيف وصلت الموافقة؟</legend>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['admin_phone', 'مكالمة هاتفية'],
                ['admin_whatsapp', 'رسالة واتساب'],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3 has-[:checked]:border-primary has-[:checked]:bg-leaf"
              >
                <input
                  type="radio"
                  name="source"
                  className="size-4 accent-primary"
                  checked={source === value}
                  onChange={() => setSource(value)}
                  data-testid={`radio-source-${value}`}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <CheckRow
          checked={teamConfirmed}
          onChange={setTeamConfirmed}
          testId="checkbox-team-confirmed"
        >
          أكدت الجمعية جاهزية فريقها واستلام الكمية كاملة
        </CheckRow>
        <FormError message={error} />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={
            !isEligible ||
            vehicle === null ||
            source === null ||
            !teamConfirmed ||
            record.isPending
          }
          data-testid="button-confirm-acceptance"
        >
          {record.isPending ? 'جارٍ التسجيل' : 'تسجيل الموافقة وتأكيد الحجز'}
        </button>
      </form>
    </Modal>
  );
}

function BackupDialog({
  batchId,
  candidate,
  onClose,
}: {
  batchId: number;
  candidate: Candidate;
  onClose: () => void;
}) {
  const backup = useStartBackupOutreach();
  const { apply, refresh } = useSyncBatch();
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setError(null);
    try {
      await apply(
        await backup.mutateAsync({
          id: batchId,
          data: { charityId: candidate.charityId },
        }),
      );
      toast.success('بدأ التواصل الاحتياطي');
      onClose();
    } catch (failure) {
      setError(errorMessage(failure));
      refresh();
    }
  };
  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !backup.isPending) onClose();
      }}
      title="بدء التواصل الاحتياطي؟"
      description={candidate.name}
      size="max-w-md"
    >
      <div className="flex flex-col gap-5">
        <p>
          ستُحدَّد هذه الجمعية كخيار احتياطي للدفعة. لا يُعد ذلك حجزاً حتى تسجّل
          موافقتها.
        </p>
        <FormError message={error} />
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="btn btn-outline"
            disabled={backup.isPending}
            onClick={onClose}
            data-testid="button-dismiss-backup"
          >
            تراجع
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={backup.isPending}
            onClick={() => void submit()}
            data-testid="button-confirm-backup"
          >
            {backup.isPending ? 'جارٍ البدء' : 'بدء التواصل'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function CoordinationPanel({ detail }: { detail: BatchDetail }) {
  const { batch } = detail;
  const [dialog, setDialog] = useState<{
    kind: 'accept' | 'backup';
    candidate: Candidate;
  } | null>(null);
  const query = useGetCoordination(batch.id, {
    query: {
      queryKey: getGetCoordinationQueryKey(batch.id),
      refetchInterval: REFRESH_MS,
    },
  });
  const canCoordinate =
    !batch.isSafetyHold &&
    (batch.status === 'available' || batch.status === 'fallback');
  // Live data wins; the snapshot keeps an open dialog intact between polls.
  const live = query.data?.candidates.find(
    (item) => item.charityId === dialog?.candidate.charityId,
  );

  return (
    <>
      <QueryView query={query} skeleton={<Skeleton className="h-72" />}>
        {(data) => (
          <>
            {data.assignment ? (
              <section className="panel border-primary p-5 sm:p-6">
                <SectionHeading
                  title="التكليف المؤكد"
                  description="أرسل تفاصيل الاستلام إلى الجمعية صاحبة الحجز"
                  aside={
                    <StatusBadge status={{ label: 'حجز مؤكد', tone: 'done' }} />
                  }
                />
                <div className="mt-4">
                  <MessagePreview
                    message={data.assignment}
                    action="فتح التكليف في واتساب"
                  />
                </div>
              </section>
            ) : null}
            {canCoordinate ? (
              <section className="panel overflow-hidden">
                <div className="flex flex-col gap-4 border-b border-border p-5 sm:p-6">
                  <SectionHeading
                    title="التنسيق مع الجمعيات"
                    description={
                      data.outreachStage === 'not_started'
                        ? 'الجمعيات المؤهلة، الأقرب أولاً'
                        : `بدأ التواصل في ${formatDateTime(data.outreachStartedAt)}`
                    }
                    aside={<StatusBadge status={STAGES[data.outreachStage]} />}
                  />
                  <p className="flex items-start gap-2 rounded-lg bg-leaf px-4 py-2.5 text-[13px] text-primary">
                    <Info
                      className="mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    فتح واتساب لا يسجّل موافقة ولا يحجز الدفعة. سجّل الموافقة هنا
                    بعد أن تؤكدها الجمعية.
                  </p>
                </div>
                {data.candidates.length ? (
                  <ul className="divide-y divide-border">
                    {data.candidates.map((candidate) => (
                      <li
                        key={candidate.charityId}
                        className="flex flex-col gap-3 p-5 sm:p-6"
                        data-testid={`row-candidate-${candidate.charityId}`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <h3 className="font-sans text-base font-semibold">
                              {candidate.name}
                            </h3>
                            <p className="text-[13px] tabular-nums text-muted-foreground">
                              {formatNumber(candidate.distanceKm)} كم،{' '}
                              {candidate.contactPerson}
                            </p>
                            <PhoneLink phone={candidate.officialPhone} />
                          </div>
                          {data.backupCharityId === candidate.charityId ? (
                            <StatusBadge
                              status={{
                                label: 'الجمعية الاحتياطية',
                                tone: 'gold',
                              }}
                            />
                          ) : (
                            <StatusBadge
                              status={
                                candidate.inCurrentWave
                                  ? { label: 'ضمن الموجة الحالية', tone: 'green' }
                                  : { label: 'خارج الموجة الحالية', tone: 'gray' }
                              }
                            />
                          )}
                        </div>
                        <details className="rounded-lg border border-border bg-background px-4">
                          <summary
                            className="flex min-h-11 cursor-pointer items-center font-semibold text-primary"
                            data-testid={`toggle-request-${candidate.charityId}`}
                          >
                            معاينة طلب الاستلام
                          </summary>
                          <div className="pb-4">
                            <MessagePreview
                              message={candidate.request}
                              action="طلب الاستلام عبر واتساب"
                            />
                          </div>
                        </details>
                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() =>
                              setDialog({ kind: 'accept', candidate })
                            }
                            data-testid={`button-accept-${candidate.charityId}`}
                          >
                            تسجيل موافقة الجمعية
                          </button>
                          {data.canStartBackup ? (
                            <button
                              type="button"
                              className="btn btn-outline"
                              onClick={() =>
                                setDialog({ kind: 'backup', candidate })
                              }
                              data-testid={`button-backup-${candidate.charityId}`}
                            >
                              اختيارها كاحتياطية
                            </button>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    title="لا جمعيات مؤهلة الآن"
                    hint="لا توجد جمعية موثّقة لديها وسيلة نقل متاحة تناسب هذه الدفعة."
                  />
                )}
              </section>
            ) : null}
          </>
        )}
      </QueryView>
      {dialog?.kind === 'accept' ? (
        <AcceptanceDialog
          batchId={batch.id}
          candidate={live ?? dialog.candidate}
          isEligible={live !== undefined}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'backup' ? (
        <BackupDialog
          batchId={batch.id}
          candidate={dialog.candidate}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}
