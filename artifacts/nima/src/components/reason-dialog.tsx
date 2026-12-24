import { useState } from 'react';
import type { BatchDetail, ReleaseInput } from '@workspace/api-client-react';
import { ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { FormError } from '@/components/form';
import { Modal } from '@/components/modal';
import { useSyncBatch } from '@/hooks/use-sync-batch';
import { errorMessage } from '@/lib/errors';

/** Confirmation that requires a written reason. Mount it only while open. */
export function ReasonDialog({
  title,
  text,
  label = 'السبب',
  confirm,
  done,
  danger = true,
  onSubmit,
  onClose,
}: {
  title: string;
  text: string;
  label?: string;
  confirm: string;
  done: string;
  danger?: boolean;
  onSubmit: (reason: string) => Promise<BatchDetail>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const { apply, refresh } = useSyncBatch();

  const submit = async () => {
    const value = reason.trim();
    if (value.length < 3) {
      setError('اكتب 3 أحرف على الأقل.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      await apply(await onSubmit(value));
      toast.success(done);
      onClose();
    } catch (failure) {
      setError(errorMessage(failure));
      refresh();
      setPending(false);
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
      title={title}
      size="max-w-lg"
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <p>{text}</p>
        <label className="flex flex-col gap-1.5 font-semibold">
          {label}
          <textarea
            rows={3}
            maxLength={500}
            required
            className="field py-2.5 font-normal"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            data-testid="input-reason"
          />
        </label>
        <FormError message={error} />
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="btn btn-outline"
            disabled={pending}
            onClick={onClose}
            data-testid="button-dismiss-reason"
          >
            تراجع
          </button>
          <button
            type="submit"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            disabled={pending}
            data-testid="button-confirm-reason"
          >
            {pending ? 'جارٍ التنفيذ' : confirm}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Ordinary release and safety rejection are kept as two distinct actions. */
export function ReleaseActions({
  onRelease,
}: {
  onRelease: (input: ReleaseInput) => Promise<BatchDetail>;
}) {
  const [mode, setMode] = useState<'release' | 'safety' | null>(null);
  return (
    <>
      <button
        type="button"
        className="btn w-full bg-muted hover:bg-border"
        onClick={() => setMode('release')}
        data-testid="button-release-claim"
      >
        تحرير الحجز
      </button>
      <div className="border-t border-border pt-4">
        <p className="mb-2 text-xs text-muted-foreground">
          إذا كان الطعام غير آمن أو مشكوكاً في سلامته:
        </p>
        <button
          type="button"
          className="btn btn-danger w-full border border-danger"
          onClick={() => setMode('safety')}
          data-testid="button-safety-reject"
        >
          <ShieldAlert className="size-4" aria-hidden="true" />
          رفض الدفعة لأسباب السلامة
        </button>
      </div>
      {mode ? (
        <ReasonDialog
          key={mode}
          title={
            mode === 'safety' ? 'رفض الدفعة لأسباب السلامة' : 'تحرير الحجز'
          }
          text={
            mode === 'safety'
              ? 'ستُعلَّق الدفعة ولن تُتاح لأي جمعية قبل مراجعة الإدارة. اذكر ما لاحظته بدقة.'
              : 'سيُلغى هذا الحجز وتعود الدفعة متاحة لجمعيات أخرى إن بقي وقت للاستلام.'
          }
          label={mode === 'safety' ? 'مشكلة السلامة' : 'سبب التحرير'}
          confirm={mode === 'safety' ? 'تأكيد الرفض' : 'تحرير الحجز'}
          done={
            mode === 'safety' ? 'سُجّل الرفض وعُلّقت الدفعة' : 'حُرّر الحجز'
          }
          onSubmit={(reason) =>
            onRelease({ reason, isSafetyRejection: mode === 'safety' })
          }
          onClose={() => setMode(null)}
        />
      ) : null}
    </>
  );
}
