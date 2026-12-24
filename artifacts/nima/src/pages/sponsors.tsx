import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import {
  useGetRegister,
  getGetRegisterQueryKey,
  useSaveSponsor,
  useSaveAgreement,
  useGetAdminDashboard,
  getGetAdminDashboardQueryKey,
  type SponsorRecord,
  type AgreementRecord,
  type Register,
} from "@workspace/api-client-react";
import { queryClient } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { formatDecimal, formatNumber } from "@/lib/format";
import { Modal } from "@/components/modal";
import { OrgMark } from "@/components/brand";
import { MediaField } from "@/components/media-field";
import { QueryView } from "@/components/kit";
import { REFRESH_MS, usePageTitle } from "@/hooks/use-page";

const flag = (f: FormData, key: string) => (f.has(key) ? "yes" : "no");
function Controls({ pending, error }: { pending: boolean; error: unknown }) {
  return (
    <>
      {error ? (
        <p className="text-danger-ink" role="alert">
          {errorMessage(error)}
        </p>
      ) : null}
      <button className="btn btn-primary w-full" disabled={pending}>
        {pending ? "جارٍ الحفظ…" : "حفظ البيانات"}
      </button>
    </>
  );
}
function SponsorForm({ row, done }: { row?: SponsorRecord; done: () => void }) {
  const save = useSaveSponsor();
  const [logo, setLogo] = useState<File>();
  const [remove, setRemove] = useState(false);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        save.mutate(
          {
            data: {
              id: row?.id.toString(),
              name: String(f.get("name")),
              kind: f.get("kind") === "ngo" ? "ngo" : "company",
              link: String(f.get("link")),
              active: flag(f, "active"),
              featured: flag(f, "featured"),
              consent: flag(f, "consent"),
              logo,
              remove: remove ? "yes" : "no",
            },
          },
          { onSuccess: done },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          اسم الراعي
          <input
            name="name"
            required
            maxLength={255}
            defaultValue={row?.name}
            className="field mt-2"
          />
        </label>
        <label>
          نوع الراعي
          <select className="field mt-2" name="kind" defaultValue={row?.kind}>
            <option value="company">شركة</option>
            <option value="ngo">منظمة غير حكومية</option>
          </select>
        </label>
      </div>
      <label>
        الموقع الرسمي (اختياري)
        <input
          name="link"
          dir="ltr"
          type="url"
          maxLength={500}
          defaultValue={row?.link}
          className="field mt-2"
          placeholder="https://"
        />
      </label>
      <MediaField
        label="شعار الراعي (اختياري)"
        current={remove ? "" : row?.logoUrl}
        file={logo}
        onChange={(f) => {
          setLogo(f);
          setRemove(!f);
        }}
      />
      <label>
        <input
          type="checkbox"
          name="active"
          defaultChecked={row?.active ?? true}
        />{" "}
        الراعي نشط
      </label>
      <label>
        <input type="checkbox" name="consent" defaultChecked={row?.consent} />{" "}
        وافق الراعي على الظهور العلني
      </label>
      <label>
        <input type="checkbox" name="featured" defaultChecked={row?.featured} />{" "}
        اعتماد العرض ضمن «رعاة نِعمة» خلال سريان الاتفاقية
      </label>
      <Controls pending={save.isPending} error={save.error} />
    </form>
  );
}
function AgreementForm({
  row,
  sponsors,
  done,
}: {
  row?: AgreementRecord;
  sponsors: SponsorRecord[];
  done: () => void;
}) {
  const save = useSaveAgreement();
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const get = (name: string) => String(f.get(name)).trim();
        save.mutate(
          {
            data: {
              id: row?.id,
              sponsorId: row?.sponsorId ?? Number(get("sponsorId")),
              budget: get("budget"),
              currency: get("currency").toUpperCase(),
              fee: get("fee"),
              start: get("start"),
              end: get("end"),
              active: f.has("active"),
            },
          },
          { onSuccess: done },
        );
      }}
    >
      <label className="block">
        الراعي
        <select
          className="field mt-2"
          name="sponsorId"
          required
          disabled={!!row}
          defaultValue={row?.sponsorId ?? ""}
        >
          <option value="" disabled>
            اختر الراعي
          </option>
          {sponsors.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <label>
          ميزانية الرعاية
          <input
            className="field mt-2"
            dir="ltr"
            name="budget"
            required
            inputMode="decimal"
            defaultValue={row?.budget}
          />
        </label>
        <label>
          العملة
          <input
            className="field mt-2 uppercase"
            dir="ltr"
            name="currency"
            required
            pattern="[A-Za-z]{3}"
            maxLength={3}
            defaultValue={row?.currency ?? "USD"}
          />
        </label>
        <label>
          رسم الوجبة
          <input
            className="field mt-2"
            dir="ltr"
            name="fee"
            required
            inputMode="decimal"
            defaultValue={row?.fee}
          />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          تاريخ البداية
          <input
            className="field mt-2"
            name="start"
            type="date"
            required
            defaultValue={row?.start}
          />
        </label>
        <label>
          تاريخ الانتهاء
          <input
            className="field mt-2"
            name="end"
            type="date"
            required
            defaultValue={row?.end}
          />
        </label>
      </div>
      <label className="block">
        <input
          name="active"
          type="checkbox"
          defaultChecked={row?.active ?? true}
        />{" "}
        تفعيل الاتفاقية
      </label>
      <p className="text-sm text-muted-foreground">
        اتفاقية نشطة واحدة لكل راعٍ. لا يغيّر تعديل الرسم المبالغ المستحقة سابقاً.
      </p>
      <Controls pending={save.isPending} error={save.error} />
    </form>
  );
}
type Editor =
  | { type: "sponsor"; row?: SponsorRecord }
  | { type: "agreement"; row?: AgreementRecord };
function Management({ data }: { data: Register }) {
  const [edit, setEdit] = useState<Editor>();
  const { sponsors, agreements } = data;
  const dashboard = useGetAdminDashboard({
    query: {
      queryKey: getGetAdminDashboardQueryKey(),
      refetchInterval: REFRESH_MS,
    },
  });
  const done = async () => {
    await queryClient.invalidateQueries();
    setEdit(undefined);
    toast.success("تم حفظ البيانات");
  };
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px]">الرعاة واتفاقيات الرعاية</h1>
          <p className="text-sm text-muted-foreground">
            تُحتسب رسوم الخدمة على الوجبات الموثقة عند الاستلام، ولا تمثل مدفوعات
            مؤكدة.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn btn-outline"
            onClick={() => setEdit({ type: "sponsor" })}
          >
            <Plus size={16} />
            إضافة راعٍ
          </button>
          {sponsors.length > 0 && (
            <button
              className="btn btn-primary"
              onClick={() => setEdit({ type: "agreement" })}
            >
              <Plus size={16} />
              إضافة اتفاقية
            </button>
          )}
        </div>
      </header>
      <QueryView query={dashboard}>
        {({ sponsorship: s }) => (
          <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            {[
              "الوجبات المموّلة",
              "ميزانيات الرعاية النشطة",
              "رسوم الخدمة المستحقة",
              "الرصيد المتاح",
            ].map((label, i) => (
              <article className="panel min-w-0 space-y-2 p-4" key={label}>
                <p className="text-sm text-muted-foreground">{label}</p>
                <div className="break-words text-xl font-bold text-primary">
                  {!i
                    ? formatNumber(s.fundedMeals)
                    : s.totals.length
                      ? s.totals.map((t) => (
                          <div
                            dir="ltr"
                            className="text-right"
                            key={t.currency}
                          >
                            {formatDecimal(
                              i === 1
                                ? t.budget
                                : i === 2
                                  ? t.accrued
                                  : t.remaining,
                            )}{" "}
                            {t.currency}
                          </div>
                        ))
                      : "—"}
                </div>
              </article>
            ))}
          </section>
        )}
      </QueryView>
      <section className="panel min-w-0 overflow-hidden">
        <h2 className="border-b border-border p-5 text-xl">اتفاقيات الرعاية</h2>
        {!agreements.length ? (
          <p className="p-5">
            {sponsors.length
              ? "أضف اتفاقية لبدء التمويل."
              : "أضف راعياً أولاً لإنشاء اتفاقية."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-right text-sm [&_td]:p-4 [&_th]:p-4">
              <thead className="bg-background text-muted-foreground">
                <tr>
                  {[
                    "الراعي",
                    "الميزانية",
                    "رسم الوجبة",
                    "الوجبات المموّلة",
                    "المستحق",
                    "المتبقي",
                    "تاريخ الانتهاء",
                    "الحالة",
                    "الإجراءات",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {agreements.map((a) => (
                  <tr key={a.id} className="border-t border-border">
                    <td>{sponsors.find((s) => s.id === a.sponsorId)?.name}</td>
                    <td dir="ltr">
                      {formatDecimal(a.budget)} {a.currency}
                    </td>
                    <td>{formatDecimal(a.fee)}</td>
                    <td>{formatNumber(a.meals)}</td>
                    <td>{formatDecimal(a.accrued)}</td>
                    <td>
                      {formatDecimal(a.remaining)}
                      <progress
                        className="mt-2 block h-1 w-20 accent-primary"
                        max={Number(a.budget)}
                        value={Number(a.accrued)}
                        aria-label="نسبة استخدام الميزانية"
                      />
                    </td>
                    <td>{a.end}</td>
                    <td>
                      <span
                        className={`pill ${a.active ? "bg-leaf text-primary" : "bg-muted"}`}
                      >
                        {a.active ? "نشطة" : "متوقفة"}
                      </span>
                    </td>
                    <td>
                      <button
                        className="font-semibold text-primary"
                        onClick={() => setEdit({ type: "agreement", row: a })}
                      >
                        تعديل
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="panel divide-y divide-border">
        <h2 className="p-5 text-xl">سجل الرعاة</h2>
        {sponsors.map((s) => (
          <article key={s.id} className="flex items-center gap-3 p-5">
            <OrgMark key={s.logoUrl} name={s.name} logoUrl={s.logoUrl} />
            <div className="min-w-0 flex-1 break-words">
              <h3>{s.name}</h3>
              <p className="text-sm text-muted-foreground">
                {s.kind === "ngo" ? "منظمة غير حكومية" : "شركة"} ·{" "}
                {s.active ? "نشط" : "متوقف"} ·{" "}
                {s.featured && s.consent
                  ? "معتمد للعرض أثناء الرعاية"
                  : "غير معتمد للعرض"}
              </p>
            </div>
            <button
              className="btn btn-outline px-3"
              onClick={() => setEdit({ type: "sponsor", row: s })}
            >
              تعديل
            </button>
          </article>
        ))}
      </section>
      {edit && (
        <Modal
          open
          title={`${edit.row ? "تعديل" : "إضافة"} ${edit.type === "sponsor" ? "بيانات الراعي" : "اتفاقية رعاية"}`}
          onOpenChange={(open) => {
            if (!open) setEdit(undefined);
          }}
        >
          {edit.type === "sponsor" ? (
            <SponsorForm row={edit.row} done={done} />
          ) : (
            <AgreementForm row={edit.row} sponsors={sponsors} done={done} />
          )}
        </Modal>
      )}
    </>
  );
}
export default function Sponsors() {
  usePageTitle("الرعاة واتفاقيات الرعاية");
  const query = useGetRegister({
    query: { queryKey: getGetRegisterQueryKey(), refetchInterval: REFRESH_MS },
  });
  return (
    <QueryView query={query}>{(data) => <Management data={data} />}</QueryView>
  );
}
