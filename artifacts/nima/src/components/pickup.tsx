import { Modal } from "./modal";
import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, LockKeyhole } from "lucide-react";
import {
  useConfirmPickup,
  type BatchDetail,
  type ClaimInfo,
} from "@workspace/api-client-react";
import { queryClient } from "@/lib/auth";
import { formatDateTime, formatMeals } from "@/lib/format";
import { errorMessage } from "@/lib/errors";
import { MediaField } from "./media-field";

export function Evidence({ claim }: { claim: ClaimInfo }) {
  const [photo, setPhoto] = useState<string>();
  if (!claim.hasPickup) return null;
  return (
    <section className="panel space-y-3 p-5 text-sm [overflow-wrap:anywhere]">
      <h2 className="flex items-center gap-2 text-lg">
        <LockKeyhole size={18} />
        توثيق الاستلام الخاص
      </h2>
      {claim.collectedAt && <p>{formatDateTime(claim.collectedAt)}</p>}
      {claim.varianceReason && <p>سبب الفرق: {claim.varianceReason}</p>}
      {claim.notes && <p>ملاحظات: {claim.notes}</p>}
      <div className="flex flex-wrap gap-2">
        {(claim.hasDelivery ? ["pickup", "delivery"] : ["pickup"]).map(
          (kind) => (
            <button
              key={kind}
              className="btn btn-outline"
              onClick={() => setPhoto(kind)}
            >
              {kind === "pickup" ? "صورة الاستلام" : "صورة التسليم"}
            </button>
          ),
        )}
      </div>
      {photo && (
        <Modal
          open
          title={photo === "pickup" ? "صورة الاستلام" : "صورة التسليم"}
          onOpenChange={(open) => {
            if (!open) setPhoto(undefined);
          }}
        >
          <img
            className="max-h-[70vh] object-contain"
            alt="صورة التوثيق الخاصة"
            src={`/api/evidence/${claim.id}/${photo}`}
          />
        </Modal>
      )}
    </section>
  );
}
export function Success({ meals, id }: { meals: number; id: number }) {
  return (
    <section
      role="status"
      className="panel mx-auto w-full max-w-xl space-y-4 border-primary p-7 text-center"
    >
      <CheckCircle2 className="mx-auto size-14 rounded-full bg-leaf p-3 text-primary" />
      <h2 className="text-2xl">تم توثيق الاستلام بنجاح</h2>
      <p>
        تم استلام <strong className="text-primary">{formatMeals(meals)}</strong>{" "}
        من التبرع رقم {id}.
      </p>
      <p className="text-sm text-muted-foreground">
        أُضيفت الوجبات إلى سجلّ الجمعية وأصبحت وسيلة النقل متاحة لحجز جديد.
      </p>
      <Link
        className="btn w-full bg-leaf text-primary hover:bg-muted"
        to="/charity"
      >
        العودة إلى التبرعات المتاحة
      </Link>
    </section>
  );
}
export function Pickup({
  detail,
  claim,
}: {
  detail: BatchDetail;
  claim: ClaimInfo;
}) {
  const { batch } = detail;
  const [count, setCount] = useState("");
  const [pickup, setPickup] = useState<File>();
  const [delivery, setDelivery] = useState<File>();
  const confirm = useConfirmPickup();
  const differs = !!count && Number(count) !== batch.estimatedQuantity;
  if (confirm.data) return <Success meals={confirm.data.meals} id={batch.id} />;
  return (
    <form
      className="panel space-y-5 p-5 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pickup || confirm.isPending) return;
        const form = new FormData(e.currentTarget);
        confirm.mutate(
          {
            id: claim.id,
            data: {
              count,
              reason: String(form.get("reason") ?? ""),
              notes: String(form.get("notes") ?? ""),
              pickup,
              delivery,
            },
          },
          {
            onSuccess: () => {
              window.scrollTo(0, 0);
              void queryClient.invalidateQueries();
            },
          },
        );
      }}
    >
      <h2 className="text-xl">تأكيد استلام التبرع</h2>
      <div className="grid grid-cols-2 rounded-lg bg-background p-4 text-center text-sm">
        <p>
          مرجع التبرع
          <strong className="block text-lg" dir="ltr">
            NM-{batch.id}
          </strong>
        </p>
        <p>
          العدد المتوقع
          <strong className="block text-lg">
            {formatMeals(batch.estimatedQuantity)}
          </strong>
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          العدد الفعلي المستلم
          <input
            className="field mt-2"
            required
            type="number"
            step="1"
            min="1"
            max="2147483647"
            value={count}
            onChange={(e) => setCount(e.target.value)}
          />
        </label>
        {differs ? (
          <label key="variance">
            سبب اختلاف الكمية (مطلوب)
            <input
              className="field mt-2"
              required
              name="reason"
              pattern=".*\S.*"
              maxLength={500}
            />
          </label>
        ) : null}
      </div>
      <MediaField
        label="صورة الاستلام (مطلوبة)"
        required
        file={pickup}
        onChange={setPickup}
      />
      <MediaField
        label="صورة التسليم (اختيارية)"
        file={delivery}
        onChange={setDelivery}
      />
      <p className="text-sm text-muted-foreground">
        صوّر الطعام فقط، دون إظهار المستفيدين. الصور خاصة بالجمعية والإدارة.
      </p>
      <label className="block">
        ملاحظات (اختيارية)
        <textarea name="notes" className="field mt-2 py-3" maxLength={1000} />
      </label>
      {confirm.error ? (
        <p role="alert" className="text-danger-ink">
          {errorMessage(confirm.error)}
        </p>
      ) : null}
      <button className="btn btn-primary w-full" disabled={confirm.isPending}>
        {confirm.isPending ? "جارٍ التوثيق…" : "تأكيد الاستلام"}
      </button>
    </form>
  );
}
