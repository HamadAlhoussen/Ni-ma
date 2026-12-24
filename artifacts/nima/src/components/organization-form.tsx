import { useState, type ReactNode } from 'react';
import { useForm, type FieldError } from 'react-hook-form';
import {
  useCreateOrganization,
  useUpdateOrganization,
  type DonorType,
  type Organization,
} from '@workspace/api-client-react';
import { CircleAlert, Eye, EyeOff } from 'lucide-react';
import { z } from 'zod';
import { errorMessage } from '@/lib/errors';
import { DONOR_TYPES, ORG_TYPES } from '@/lib/labels';
import { zodForm } from '@/lib/zod-form';

const PHONE = /^\+[1-9][0-9]{7,14}$/;
const PHONE_ERROR = 'اكتب الرقم بالصيغة الدولية، مثل +963 ثم الرقم دون فراغات';

const text = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, `الحد الأقصى ${max} حرفاً`);

const coordinate = (limit: number) =>
  z
    .string()
    .trim()
    .refine(
      (value) => value !== '' && Math.abs(Number(value)) <= limit,
      `أدخل رقماً بين -${limit} و ${limit}`,
    );

const baseSchema = z.object({
  orgType: z.enum(['donor', 'charity']),
  name: text(2, 255, 'أدخل اسم المنشأة'),
  officialPhone: z.string().trim().regex(PHONE, PHONE_ERROR),
  address: text(3, 500, 'أدخل العنوان'),
  latitude: coordinate(90),
  longitude: coordinate(180),
  contactPerson: text(2, 255, 'أدخل اسم جهة الاتصال'),
  donorType: z.string(),
  serviceAreas: z.string().trim().max(255, 'الحد الأقصى 255 حرفاً'),
  description: z.string().trim().max(500, 'الحد الأقصى 500 حرف'),
  socialLink: z
    .string()
    .trim()
    .max(500, 'الرابط طويل جداً')
    .refine(
      (value) => value === '' || /^https?:\/\/\S+$/i.test(value),
      'يجب أن يبدأ الرابط بـ http:// أو https://',
    ),
  userFullName: z.string().trim().max(255, 'الحد الأقصى 255 حرفاً'),
  userEmail: z.string().trim().max(255, 'الحد الأقصى 255 حرفاً'),
  userPhone: z.string().trim(),
  password: z.string().max(72, 'الحد الأقصى 72 حرفاً'),
});
type FormValues = z.infer<typeof baseSchema>;

const buildSchema = (isNew: boolean) =>
  baseSchema.superRefine((values, ctx) => {
    const issue = (path: keyof FormValues, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (values.orgType === 'donor' && !values.donorType)
      issue('donorType', 'اختر نوع المتبرع');
    if (values.orgType === 'charity' && !values.serviceAreas)
      issue('serviceAreas', 'أدخل مناطق الخدمة');
    if (!isNew) return;
    if (values.userFullName.length < 2)
      issue('userFullName', 'أدخل اسم صاحب الحساب');
    if (!z.string().email().safeParse(values.userEmail).success)
      issue('userEmail', 'صيغة البريد الإلكتروني غير صحيحة');
    if (!PHONE.test(values.userPhone)) issue('userPhone', PHONE_ERROR);
    if (values.password.length < 10)
      issue('password', 'كلمة المرور 10 أحرف على الأقل');
  });

function defaults(org: Organization | null): FormValues {
  return {
    orgType: org?.orgType ?? 'donor',
    name: org?.name ?? '',
    officialPhone: org?.officialPhone ?? '',
    address: org?.address ?? '',
    latitude: org ? String(org.latitude) : '',
    longitude: org ? String(org.longitude) : '',
    contactPerson: org?.contactPerson ?? '',
    donorType: org?.donorType ?? '',
    serviceAreas: org?.serviceAreas ?? '',
    description: org?.description ?? '',
    socialLink: org?.socialLink ?? '',
    userFullName: '',
    userEmail: '',
    userPhone: '',
    password: '',
  };
}

function Field({
  id,
  label,
  error,
  hint,
  wide,
  children,
}: {
  id: string;
  label: string;
  error?: FieldError;
  hint?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${wide ? 'sm:col-span-2' : ''}`}>
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-note`} className="text-[13px] text-danger-ink">
          {error.message}
        </p>
      ) : hint ? (
        <p id={`${id}-note`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function OrganizationForm({
  organization,
  onSaved,
  onCancel,
}: {
  /** null creates a new organization together with its account. */
  organization: Organization | null;
  onSaved: (organization: Organization) => void;
  onCancel: () => void;
}) {
  const isNew = organization === null;
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const create = useCreateOrganization();
  const update = useUpdateOrganization();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodForm(buildSchema(isNew)),
    defaultValues: defaults(organization),
  });
  const orgType = watch('orgType');

  const input = (name: keyof FormValues, hasHint = false) => ({
    ...register(name),
    id: `org-${name}`,
    className: 'field',
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby':
      errors[name] || hasHint ? `org-${name}-note` : undefined,
    'data-testid': `input-${name}`,
  });

  const submit = handleSubmit(async (values) => {
    setServerError(null);
    const shared = {
      name: values.name,
      officialPhone: values.officialPhone,
      address: values.address,
      latitude: Number(values.latitude),
      longitude: Number(values.longitude),
      contactPerson: values.contactPerson,
      ...(values.orgType === 'donor'
        ? { donorType: values.donorType as DonorType }
        : { serviceAreas: values.serviceAreas }),
    };
    try {
      onSaved(
        organization
          ? await update.mutateAsync({
              id: organization.id,
              data: {
                ...shared,
                description: values.description,
                socialLink: values.socialLink,
              },
            })
          : await create.mutateAsync({
              data: {
                ...shared,
                orgType: values.orgType,
                userFullName: values.userFullName,
                userEmail: values.userEmail,
                userPhone: values.userPhone,
                password: values.password,
              },
            }),
      );
    } catch (error) {
      setServerError(errorMessage(error));
    }
  });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 font-display text-lg font-bold">
          بيانات المنشأة
        </legend>
        {isNew ? (
          <Field id="org-orgType" label="نوع الجهة" error={errors.orgType}>
            <select {...input('orgType')}>
              {Object.entries(ORG_TYPES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        {orgType === 'donor' ? (
          <Field
            key="donorType"
            id="org-donorType"
            label="نوع المتبرع"
            error={errors.donorType}
          >
            <select {...input('donorType')}>
              <option value="">اختر النوع</option>
              {Object.entries(DONOR_TYPES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <Field
            key="serviceAreas"
            id="org-serviceAreas"
            label="مناطق الخدمة"
            error={errors.serviceAreas}
            hint="افصل بين المناطق بفاصلة"
          >
            <input {...input('serviceAreas', true)} />
          </Field>
        )}
        <Field id="org-name" label="الاسم الرسمي" error={errors.name}>
          <input {...input('name')} />
        </Field>
        <Field
          id="org-contactPerson"
          label="جهة الاتصال"
          error={errors.contactPerson}
        >
          <input {...input('contactPerson')} />
        </Field>
        <Field
          id="org-officialPhone"
          label="الهاتف الرسمي"
          error={errors.officialPhone}
          hint="بالصيغة الدولية مع +"
        >
          <input
            {...input('officialPhone', true)}
            type="tel"
            dir="ltr"
            className="field text-right tabular-nums"
          />
        </Field>
        <Field id="org-address" label="العنوان" error={errors.address} wide>
          <input {...input('address')} />
        </Field>
        <Field id="org-latitude" label="خط العرض" error={errors.latitude}>
          <input
            {...input('latitude')}
            inputMode="decimal"
            dir="ltr"
            className="field text-right tabular-nums"
          />
        </Field>
        <Field id="org-longitude" label="خط الطول" error={errors.longitude}>
          <input
            {...input('longitude')}
            inputMode="decimal"
            dir="ltr"
            className="field text-right tabular-nums"
          />
        </Field>
        {isNew ? null : (
          <>
            <Field
              id="org-socialLink"
              label="الرابط الرسمي (اختياري)"
              error={errors.socialLink}
              wide
            >
              <input
                {...input('socialLink')}
                type="url"
                dir="ltr"
                className="field text-right"
              />
            </Field>
            <Field
              id="org-description"
              label="نبذة تعريفية (اختياري)"
              error={errors.description}
              wide
            >
              <textarea
                {...input('description')}
                rows={3}
                className="field py-2.5"
              />
            </Field>
          </>
        )}
      </fieldset>

      {isNew ? (
        <fieldset className="grid gap-4 border-t border-border pt-6 sm:grid-cols-2">
          <legend className="float-right mb-3 w-full font-display text-lg font-bold sm:col-span-2">
            حساب الدخول
          </legend>
          <Field
            id="org-userFullName"
            label="الاسم الكامل"
            error={errors.userFullName}
          >
            <input {...input('userFullName')} autoComplete="off" />
          </Field>
          <Field
            id="org-userEmail"
            label="البريد الإلكتروني"
            error={errors.userEmail}
          >
            <input
              {...input('userEmail')}
              type="email"
              dir="ltr"
              autoComplete="off"
              className="field text-right"
            />
          </Field>
          <Field
            id="org-userPhone"
            label="هاتف صاحب الحساب"
            error={errors.userPhone}
            hint="بالصيغة الدولية مع +"
          >
            <input
              {...input('userPhone', true)}
              type="tel"
              dir="ltr"
              autoComplete="off"
              className="field text-right tabular-nums"
            />
          </Field>
          <Field
            id="org-password"
            label="كلمة المرور الأولية"
            error={errors.password}
            hint="10 أحرف على الأقل، وسلّمها لصاحب الحساب مباشرة"
          >
            <div className="relative">
              <input
                {...input('password', true)}
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete="new-password"
                className="field pl-12 text-right"
              />
              <button
                type="button"
                className="absolute left-0 top-0 flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:text-primary"
                aria-label={
                  showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'
                }
                onClick={() => setShowPassword((shown) => !shown)}
                data-testid="button-toggle-new-password"
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </Field>
        </fieldset>
      ) : null}

      {serverError ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-danger-soft p-3 text-danger-ink"
          data-testid="status-form-error"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {serverError}
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:justify-end">
        <button
          type="button"
          className="btn btn-outline"
          onClick={onCancel}
          data-testid="button-cancel-form"
        >
          إلغاء
        </button>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={isSubmitting}
          data-testid="button-save-organization"
        >
          {isSubmitting
            ? 'جارٍ الحفظ'
            : isNew
              ? 'إنشاء المنشأة والحساب'
              : 'حفظ التغييرات'}
        </button>
      </div>
    </form>
  );
}
