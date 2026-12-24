import { useState } from "react";
import { toast } from "sonner";
import {
  useGetPartner,
  getGetPartnerQueryKey,
  useSavePartner,
  type PartnerProfile,
} from "@workspace/api-client-react";
import { QueryView } from "@/components/kit";
import { MediaField, usePreview } from "@/components/media-field";
import { Switch } from "@/components/ui/switch";
import { REFRESH_MS, usePageTitle } from "@/hooks/use-page";
import { errorMessage } from "@/lib/errors";
import { queryClient } from "@/lib/auth";
import { PartnerCard } from "./landing";

function Profile({ data }: { data: PartnerProfile }) {
  const [logo, setLogo] = useState<File>();
  const [remove, setRemove] = useState(false);
  const preview = usePreview(logo);
  const [description, setDescription] = useState(data.description);
  const [link, setLink] = useState(data.link);
  const [consent, setConsent] = useState(data.consent);
  const save = useSavePartner();
  const current = remove ? "" : data.logoUrl;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
      <form
        className="panel min-w-0 space-y-5 p-5 sm:p-7"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(
            {
              data: {
                logo,
                remove: remove ? "yes" : "no",
                description,
                link,
                consent: consent ? "yes" : "no",
              },
            },
            {
              onSuccess: async () => {
                await queryClient.invalidateQueries();
                toast.success("حُفظت بيانات الشريك");
              },
            },
          );
        }}
      >
        <MediaField
          label="شعار المنشأة"
          file={logo}
          current={current}
          onChange={(file) => {
            setLogo(file);
            setRemove(!file);
          }}
        />
        <label className="block">
          اسم المنشأة
          <input className="field mt-2" readOnly value={data.name} />
        </label>
        <label className="block">
          نبذة عن المنشأة
          <textarea
            className="field mt-2 py-3"
            rows={4}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <label className="block">
          الموقع الرسمي أو رابط التواصل الاجتماعي
          <input
            dir="ltr"
            type="url"
            className="field mt-2"
            maxLength={500}
            placeholder="https://"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
        </label>
        <div className="flex items-center justify-between gap-4 rounded-lg bg-background p-4">
          <label htmlFor="consent">
            أوافق على عرض منشأتي ضمن «شركاؤنا في الخير»
            <span className="block text-xs text-muted-foreground">
              يمكن سحب الموافقة بالحفظ دون التأثير على تبرعاتك.
            </span>
          </label>
          <Switch
            dir="ltr"
            id="consent"
            checked={consent}
            onCheckedChange={setConsent}
          />
        </div>
        {save.error && (
          <p role="alert" className="text-danger-ink">
            {errorMessage(save.error)}
          </p>
        )}
        <button className="btn btn-primary" disabled={save.isPending}>
          حفظ التعديلات
        </button>
      </form>
      <aside className="panel min-w-0 space-y-4 p-5 sm:p-6">
        <h2 className="text-xl">معاينة الظهور العلني</h2>
        <p className="text-sm text-muted-foreground">
          هكذا ستظهر بطاقتك بعد الموافقة واعتماد الإدارة.
        </p>
        <PartnerCard
          key={preview || current}
          partner={{
            id: data.id,
            name: data.name,
            description,
            donorType: data.donorType,
            logoUrl: preview || current,
            link,
            verifiedMeals: data.meals,
          }}
        />
        <p className="rounded-lg bg-leaf p-4 text-primary">
          الحالة الحالية:{" "}
          {!data.consent
            ? "غير منشور"
            : data.featured
              ? "ظاهر للعموم"
              : "بانتظار اعتماد الإدارة"}
        </p>
      </aside>
    </div>
  );
}
export default function Partner() {
  usePageTitle("الملف التعريفي للشريك");
  const query = useGetPartner({
    query: { queryKey: getGetPartnerQueryKey(), refetchInterval: REFRESH_MS },
  });
  return (
    <>
      <h1 className="text-[28px]">الملف التعريفي للشريك</h1>
      <QueryView query={query}>
        {(data) => (
          <Profile
            key={JSON.stringify([
              data.logoUrl,
              data.consent,
              data.link,
              data.description,
            ])}
            data={data}
          />
        )}
      </QueryView>
    </>
  );
}
