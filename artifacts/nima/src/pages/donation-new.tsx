import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import {
  getGetDonationDefaultsQueryKey,
  useCreateDonation,
  useGetDonationDefaults,
  useUploadBatchImage,
  type DonationDefaults,
  type FoodType,
  type TransportType,
} from '@workspace/api-client-react';
import { Check, ImagePlus, LocateFixed, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { batchImage, PageHeader } from '@/components/batch-detail';
import { OrgMark } from '@/components/brand';
import {
  coordinate,
  Field,
  FormError,
  PHONE,
  PHONE_ERROR,
  text,
} from '@/components/form';
import { QueryView } from '@/components/kit';
import { usePageTitle } from '@/hooks/use-page';
import { useSyncBatch } from '@/hooks/use-sync-batch';
import { useAuth } from '@/lib/auth';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatMeals } from '@/lib/format';
import { FOOD_TYPES, TRANSPORT_TYPES } from '@/lib/labels';
import { serverNow } from '@/lib/server-time';
import { zodForm } from '@/lib/zod-form';

const STORAGE = [
  'حفظ ساخن (فوق 60 درجة مئوية)',
  'تبريد (أقل من 5 درجات مئوية)',
  'تجميد (18 درجة تحت الصفر أو أقل)',
  'درجة حرارة الغرفة (أغذية جافة أو مخبوزات)',
];
const PACKAGING = [
  'عبوات فردية محكمة الإغلاق',
  'حافظات طعام كبيرة مغلقة',
  'صناديق أو أكياس مغلقة',
  'تغليف المصنع الأصلي',
];
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE = 5 * 1024 * 1024;

/** datetime-local values are typed in Damascus time (UTC+3 all year). */
const damascusTime = (value: string) =>
  Date.parse(`${value.slice(0, 16)}:00+03:00`);
const toIso = (value: string) => new Date(damascusTime(value)).toISOString();
const isDateTime = (value: string) => Number.isFinite(damascusTime(value));
const damascusInput = (time: number) =>
  new Date(time + 3 * 3_600_000).toISOString().slice(0, 16);

const DECLARATIONS = [
  ['isUnopened', 'العبوات مغلقة بإحكام ولم تُفتح بعد التعبئة.'],
  ['properStorage', 'حُفظ الطعام بالطريقة المناسبة منذ تحضيره.'],
  ['withinSafeTime', 'سيبقى الطعام صالحاً وآمناً حتى نهاية موعد الاستلام.'],
] as const;

const schema = z
  .object({
    title: text(3, 255, 'أدخل عنواناً من 3 أحرف على الأقل'),
    foodType: z.string().min(1, 'اختر نوع الطعام'),
    estimatedQuantity: z
      .string()
      .trim()
      .refine(
        (value) => /^\d+$/.test(value) && +value >= 1 && +value <= 100000,
        'أدخل عدداً صحيحاً بين 1 و 100000',
      ),
    description: z.string().trim().max(1000, 'الحد الأقصى 1000 حرف'),
    address: text(3, 500, 'أدخل عنوان الاستلام'),
    latitude: coordinate(90),
    longitude: coordinate(180),
    coordinatorPhone: z.string().trim().regex(PHONE, PHONE_ERROR),
    pickupWindowStart: z.string().refine(isDateTime, 'حدد بداية الاستلام'),
    pickupWindowEnd: z.string().refine(isDateTime, 'حدد الموعد النهائي'),
    requiredTransport: z.string().min(1, 'اختر وسيلة النقل المطلوبة'),
    prepTime: z
      .string()
      .refine((value) => !value || isDateTime(value), 'وقت غير صحيح'),
    storageMethod: z.string().min(1, 'اختر طريقة الحفظ'),
    packagingCondition: z.string().min(1, 'اختر حالة التغليف'),
    allergens: z.string().trim().max(500, 'الحد الأقصى 500 حرف'),
    allergensUnknown: z.boolean(),
    previouslyServed: z.string(),
    isUnopened: z.boolean(),
    properStorage: z.boolean(),
    withinSafeTime: z.boolean(),
  })
  .superRefine((values, ctx) => {
    const issue = (path: keyof typeof values, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (values.foodType === 'cooked' && !values.prepTime)
      issue('prepTime', 'وقت التحضير مطلوب للوجبات المطبوخة');
    if (values.prepTime && damascusTime(values.prepTime) > serverNow())
      issue('prepTime', 'لا يمكن أن يكون وقت التحضير في المستقبل');
    if (values.pickupWindowEnd) {
      const end = damascusTime(values.pickupWindowEnd);
      if (end <= serverNow())
        issue('pickupWindowEnd', 'يجب أن يكون الموعد النهائي في المستقبل');
      else if (
        values.pickupWindowStart &&
        end <= damascusTime(values.pickupWindowStart)
      )
        issue('pickupWindowEnd', 'يجب أن يأتي الموعد النهائي بعد البداية');
    }
    if (!values.allergensUnknown && !values.allergens)
      issue('allergens', 'اذكر مسببات الحساسية أو اختر أنها غير معروفة');
    if (values.previouslyServed !== 'no')
      issue(
        'previouslyServed',
        values.previouslyServed === 'yes'
          ? 'لا تقبل نِعمة طعاماً سبق تقديمه.'
          : 'أجب عن هذا السؤال',
      );
    for (const [name] of DECLARATIONS)
      if (!values[name]) issue(name, 'هذا الإقرار مطلوب للنشر');
  });
type FormValues = z.infer<typeof schema>;

function Section({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="panel flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex items-center gap-2.5 border-b border-border pb-3">
        <span className="flex size-7 items-center justify-center rounded-lg bg-leaf text-xs font-semibold tabular-nums text-primary">
          {number}
        </span>
        <h2 className="text-xl">{title}</h2>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

const CHOICE =
  'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3 has-[:checked]:border-primary has-[:checked]:bg-leaf';

function DonationForm({ defaults }: { defaults: DonationDefaults }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { apply } = useSyncBatch();
  const upload = useUploadBatchImage();
  const create = useCreateDonation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  // A retry after a rejected form reuses the image that already uploaded.
  const uploaded = useRef<{ file: File; ref: string } | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodForm(schema),
    defaultValues: {
      title: '',
      foodType: '',
      estimatedQuantity: '',
      description: '',
      address: defaults.address,
      latitude: String(defaults.latitude),
      longitude: String(defaults.longitude),
      coordinatorPhone: defaults.coordinatorPhone,
      pickupWindowStart: damascusInput(serverNow()),
      pickupWindowEnd: '',
      requiredTransport: '',
      prepTime: '',
      storageMethod: '',
      packagingCondition: '',
      allergens: '',
      allergensUnknown: false,
      previouslyServed: '',
      isUnopened: false,
      properStorage: false,
      withinSafeTime: false,
    },
  });
  const values = watch();

  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image.url);
    },
    [image],
  );

  const pickImage = (file: File | undefined) => {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type))
      return setImageError('اختر صورة بصيغة JPEG أو PNG أو WebP.');
    if (file.size > MAX_IMAGE)
      return setImageError('حجم الصورة أكبر من 5 ميغابايت.');
    setImageError(null);
    setImage({ file, url: URL.createObjectURL(file) });
  };

  const locate = () => {
    if (!navigator.geolocation) {
      toast.error('المتصفح لا يدعم تحديد الموقع. أدخل الإحداثيات يدوياً.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setValue('latitude', coords.latitude.toFixed(6), {
          shouldValidate: true,
        });
        setValue('longitude', coords.longitude.toFixed(6), {
          shouldValidate: true,
        });
        setLocating(false);
      },
      () => {
        toast.error('تعذّر تحديد موقعك. أدخل الإحداثيات يدوياً.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };

  const input = (name: keyof FormValues, hasHint = false) => ({
    ...register(name),
    id: `donation-${name}`,
    className: 'field',
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby':
      errors[name] || hasHint ? `donation-${name}-note` : undefined,
    'data-testid': `input-${name}`,
  });
  const field = (name: keyof FormValues, label: string) => ({
    id: `donation-${name}`,
    label,
    error: errors[name],
  });

  const submit = handleSubmit(async (form) => {
    setServerError(null);
    try {
      let imageRef: string | undefined;
      if (image) {
        if (uploaded.current?.file !== image.file) {
          const result = await upload.mutateAsync({
            data: { image: image.file },
          });
          uploaded.current = { file: image.file, ref: result.imageRef };
        }
        imageRef = uploaded.current?.ref;
      }
      const detail = await create.mutateAsync({
        data: {
          title: form.title,
          foodType: form.foodType as FoodType,
          estimatedQuantity: Number(form.estimatedQuantity),
          ...(form.description ? { description: form.description } : {}),
          ...(imageRef ? { imageRef } : {}),
          address: form.address,
          latitude: Number(form.latitude),
          longitude: Number(form.longitude),
          coordinatorPhone: form.coordinatorPhone,
          pickupWindowStart: toIso(form.pickupWindowStart),
          pickupWindowEnd: toIso(form.pickupWindowEnd),
          requiredTransport: form.requiredTransport as TransportType,
          checklist: {
            packagingCondition: form.packagingCondition,
            storageMethod: form.storageMethod,
            ...(form.prepTime ? { prepTime: toIso(form.prepTime) } : {}),
            ...(form.allergensUnknown ? {} : { allergens: form.allergens }),
            allergensUnknown: form.allergensUnknown,
            isPreviouslyServed: false,
            isUnopened: form.isUnopened,
            properStorage: form.properStorage,
            withinSafeTime: form.withinSafeTime,
          },
        },
      });
      await apply(detail);
      toast.success('نُشر التبرع');
      navigate(`/donor/batches/${detail.batch.id}`, { replace: true });
    } catch (error) {
      setServerError(errorMessage(error));
    }
  });

  const foodType = values.foodType as FoodType | '';
  const transport = values.requiredTransport as TransportType | '';
  const quantity = Number(values.estimatedQuantity);
  const orgName = user?.organizationName ?? user?.fullName ?? '';

  return (
    <div className="grid items-start gap-6 xl:grid-cols-12">
      <form
        onSubmit={submit}
        noValidate
        className="flex min-w-0 flex-col gap-6 xl:col-span-8"
      >
        <Section number={1} title="معلومات الطعام">
          <Field {...field('title', 'عنوان التبرع')} wide>
            <input {...input('title')} />
          </Field>
          <Field {...field('foodType', 'نوع الطعام')}>
            <select {...input('foodType')}>
              <option value="">اختر النوع</option>
              {Object.entries(FOOD_TYPES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field {...field('estimatedQuantity', 'عدد الوجبات التقريبي')}>
            <input
              {...input('estimatedQuantity')}
              inputMode="numeric"
              className="field tabular-nums"
            />
          </Field>
          <Field {...field('description', 'وصف إضافي (اختياري)')} wide>
            <textarea
              {...input('description')}
              rows={3}
              className="field py-2.5"
            />
          </Field>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-[13px] font-semibold">
              صورة الطعام (اختياري)
            </span>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-dashed border-line-strong bg-background p-4">
              {image ? (
                <img
                  src={image.url}
                  alt="معاينة الصورة المختارة"
                  className="h-20 w-28 rounded-lg object-cover"
                />
              ) : (
                <p className="flex items-center gap-3 text-[13px] text-muted-foreground">
                  <ImagePlus
                    className="size-5 text-primary"
                    aria-hidden="true"
                  />
                  JPEG أو PNG أو WebP حتى 5 ميغابايت
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <label className="btn btn-outline cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary">
                  {image ? 'استبدال الصورة' : 'اختيار صورة'}
                  <input
                    type="file"
                    accept={IMAGE_TYPES.join(',')}
                    className="sr-only"
                    onChange={(event) => {
                      pickImage(event.target.files?.[0]);
                      event.target.value = '';
                    }}
                    data-testid="input-image"
                  />
                </label>
                {image ? (
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label="إزالة الصورة"
                    onClick={() => setImage(null)}
                    data-testid="button-remove-image"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
            {imageError ? (
              <p role="alert" className="text-[13px] text-danger-ink">
                {imageError}
              </p>
            ) : null}
          </div>
        </Section>

        <Section number={2} title="معلومات الاستلام">
          <Field
            {...field('address', 'عنوان الاستلام')}
            hint="ابدأ باسم المنطقة، مثل: جرمانا، شارع الروضة. نعتمد عليه في اختيار الجمعيات."
            wide
          >
            <input {...input('address', true)} />
          </Field>
          <Field {...field('latitude', 'خط العرض')}>
            <input
              {...input('latitude')}
              inputMode="decimal"
              dir="ltr"
              className="field text-right tabular-nums"
            />
          </Field>
          <Field {...field('longitude', 'خط الطول')}>
            <input
              {...input('longitude')}
              inputMode="decimal"
              dir="ltr"
              className="field text-right tabular-nums"
            />
          </Field>
          <div className="sm:col-span-2">
            <button
              type="button"
              className="btn btn-outline w-full sm:w-auto"
              disabled={locating}
              onClick={locate}
              data-testid="button-use-location"
            >
              <LocateFixed className="size-4" aria-hidden="true" />
              {locating ? 'جارٍ تحديد الموقع' : 'استخدام موقعي الحالي'}
            </button>
          </div>
          <Field
            {...field('coordinatorPhone', 'هاتف منسق التسليم')}
            hint="بالصيغة الدولية مع +"
            wide
          >
            <input
              {...input('coordinatorPhone', true)}
              type="tel"
              dir="ltr"
              className="field text-right tabular-nums"
            />
          </Field>
          <Field
            {...field('pickupWindowStart', 'بداية الاستلام')}
            hint="بتوقيت دمشق"
          >
            <input {...input('pickupWindowStart', true)} type="datetime-local"
              max="9999-12-31T23:59" />
          </Field>
          <Field
            {...field('pickupWindowEnd', 'الموعد النهائي للاستلام')}
            hint="بتوقيت دمشق"
          >
            <input {...input('pickupWindowEnd', true)} type="datetime-local"
              max="9999-12-31T23:59" />
          </Field>
          <fieldset
            className="sm:col-span-2"
            aria-describedby={
              errors.requiredTransport ? 'transport-error' : undefined
            }
          >
            <legend className="mb-2 text-[13px] font-semibold">
              وسيلة النقل المطلوبة
            </legend>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {Object.entries(TRANSPORT_TYPES).map(([value, label]) => (
                <label key={value} className={CHOICE}>
                  <input
                    type="radio"
                    value={value}
                    className="size-4 accent-primary"
                    {...register('requiredTransport')}
                    data-testid={`radio-transport-${value}`}
                  />
                  {label}
                </label>
              ))}
            </div>
            {errors.requiredTransport ? (
              <p
                id="transport-error"
                className="mt-1.5 text-[13px] text-danger-ink"
              >
                {errors.requiredTransport.message}
              </p>
            ) : null}
          </fieldset>
        </Section>

        <Section number={3} title="سلامة الغذاء">
          <Field
            {...field(
              'prepTime',
              foodType === 'cooked' ? 'وقت التحضير' : 'وقت التحضير (اختياري)',
            )}
            hint="بتوقيت دمشق، ومطلوب للوجبات المطبوخة"
          >
            <input {...input('prepTime', true)} type="datetime-local"
              max="9999-12-31T23:59" />
          </Field>
          <Field {...field('storageMethod', 'طريقة الحفظ الحالية')}>
            <select {...input('storageMethod')}>
              <option value="">اختر طريقة الحفظ</option>
              {STORAGE.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </Field>
          <Field {...field('packagingCondition', 'حالة التغليف')}>
            <select {...input('packagingCondition')}>
              <option value="">اختر حالة التغليف</option>
              {PACKAGING.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </Field>
          <div>
            <Field
              {...field('allergens', 'مسببات الحساسية')}
              hint="مثل: مكسرات، حليب، قمح. أو اكتب: لا يوجد"
            >
              <input
                {...input('allergens', true)}
                readOnly={values.allergensUnknown}
                className="field read-only:opacity-50"
              />
            </Field>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[13px]">
              <input
                type="checkbox"
                className="size-5 accent-primary"
                {...register('allergensUnknown')}
                data-testid="checkbox-allergens-unknown"
              />
              مسببات الحساسية غير معروفة
            </label>
          </div>
          <fieldset
            className="sm:col-span-2"
            aria-describedby={errors.previouslyServed ? 'served-error' : undefined}
          >
            <legend className="mb-2 text-[13px] font-semibold">
              هل سبق تقديم هذا الطعام للضيوف أو الزبائن؟
            </legend>
            <div className="grid max-w-sm grid-cols-2 gap-3">
              {[
                ['no', 'لا'],
                ['yes', 'نعم'],
              ].map(([value, label]) => (
                <label key={value} className={CHOICE}>
                  <input
                    type="radio"
                    value={value}
                    className="size-4 accent-primary"
                    {...register('previouslyServed')}
                    data-testid={`radio-served-${value}`}
                  />
                  {label}
                </label>
              ))}
            </div>
            {errors.previouslyServed || values.previouslyServed === 'yes' ? (
              <p
                id="served-error"
                role="alert"
                className="mt-1.5 text-[13px] text-danger-ink"
              >
                {values.previouslyServed === 'yes'
                  ? 'لا تقبل نِعمة طعاماً سبق تقديمه.'
                  : errors.previouslyServed?.message}
              </p>
            ) : null}
          </fieldset>
          <fieldset className="sm:col-span-2">
            <legend className="mb-1 text-[13px] font-semibold">
              إقرارات السلامة
            </legend>
            {DECLARATIONS.map(([name, label]) => (
              <div key={name}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-primary"
                    aria-invalid={Boolean(errors[name])}
                    aria-describedby={errors[name] ? `${name}-error` : undefined}
                    {...register(name)}
                    data-testid={`checkbox-${name}`}
                  />
                  {label}
                </label>
                {errors[name] ? (
                  <p
                    id={`${name}-error`}
                    className="pr-8 text-[13px] text-danger-ink"
                  >
                    {errors[name]?.message}
                  </p>
                ) : null}
              </div>
            ))}
          </fieldset>
          <div className="flex flex-col gap-4 border-t border-border pt-5 sm:col-span-2">
            {Object.keys(errors).length ? (
              <FormError message="راجع الحقول المطلوبة أعلاه ثم أعد النشر." />
            ) : null}
            <FormError message={serverError} />
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Link
                to="/donor"
                className="btn btn-outline"
                data-testid="link-cancel-donation"
              >
                إلغاء
              </Link>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isSubmitting}
                data-testid="button-publish-donation"
              >
                <Check className="size-4" aria-hidden="true" />
                {upload.isPending
                  ? 'جارٍ رفع الصورة'
                  : isSubmitting
                    ? 'جارٍ النشر'
                    : 'تأكيد ونشر التبرع'}
              </button>
            </div>
          </div>
        </Section>
      </form>

      <aside className="panel p-5 xl:sticky xl:top-28 xl:col-span-4">
        <h2 className="mb-4 text-xl">معاينة التبرع للجمعيات</h2>
        <article className="overflow-hidden rounded-xl border border-border">
          <div className="relative">
            <img
              src={
                image?.url ??
                batchImage({ imageUrl: null, foodType: foodType || 'cooked' })
              }
              alt=""
              className="h-44 w-full bg-leaf object-cover"
            />
            {isDateTime(values.pickupWindowEnd) ? (
              <span className="pill absolute right-3 top-3 bg-warning-soft tabular-nums text-warning-ink">
                متاح حتى {formatDateTime(toIso(values.pickupWindowEnd))}
              </span>
            ) : null}
          </div>
          <div className="flex flex-col gap-3 p-4">
            <span className="flex items-center gap-2 text-[13px] font-semibold">
              <OrgMark name={orgName} className="size-8 text-sm" />
              {orgName}
            </span>
            <h3 className="text-xl [overflow-wrap:anywhere]">
              {values.title || 'عنوان التبرع'}
            </h3>
            <dl className="flex flex-col gap-2 border-t border-border pt-3 text-[13px]">
              {[
                ['الكمية', quantity > 0 ? formatMeals(quantity) : ''],
                ['نوع الطعام', foodType && FOOD_TYPES[foodType]],
                ['النقل', transport && TRANSPORT_TYPES[transport]],
                ['العنوان', values.address],
                ['الحفظ', values.storageMethod],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="shrink-0 text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 text-end tabular-nums [overflow-wrap:anywhere]">
                    {value || 'لم يُحدد'}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </article>
      </aside>
    </div>
  );
}

export default function DonationNew() {
  usePageTitle('إضافة تبرع');
  // Loaded once per visit so a refetch can never reset the form.
  const defaults = useGetDonationDefaults({
    query: {
      queryKey: getGetDonationDefaultsQueryKey(),
      staleTime: Infinity,
      gcTime: 0,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  });
  return (
    <>
      <PageHeader
        back="/donor"
        backLabel="العودة إلى لوحة التحكم"
        title="إضافة تبرع غذائي جديد"
        subtitle="أدخل بيانات الطعام وشروط السلامة ليظهر التبرع للجمعيات القريبة."
      />
      <QueryView query={defaults}>
        {(data) => <DonationForm defaults={data} />}
      </QueryView>
    </>
  );
}
