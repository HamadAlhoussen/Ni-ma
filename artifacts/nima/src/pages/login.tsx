import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate } from 'react-router-dom';
import {
  getGetLandingQueryKey,
  useGetLanding,
} from '@workspace/api-client-react';
import {
  ArrowRight,
  CircleAlert,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  Sprout,
} from 'lucide-react';
import { z } from 'zod';
import { Brand } from '@/components/brand';
import { usePageTitle } from '@/hooks/use-page';
import { useAuth } from '@/lib/auth';
import { errorMessage } from '@/lib/errors';
import { assetUrl, formatNumber } from '@/lib/format';
import { ROLE_HOME } from '@/lib/labels';
import { zodForm } from '@/lib/zod-form';

const schema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'أدخل بريدك الإلكتروني')
    .max(255, 'البريد الإلكتروني طويل جداً')
    .email('صيغة البريد الإلكتروني غير صحيحة'),
  password: z
    .string()
    .min(1, 'أدخل كلمة المرور')
    .max(72, 'كلمة المرور طويلة جداً'),
});
type LoginValues = z.infer<typeof schema>;

export default function Login() {
  usePageTitle('تسجيل الدخول');
  const auth = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const { data: impact } = useGetLanding({
    query: { queryKey: getGetLandingQueryKey() },
  });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodForm(schema),
    defaultValues: { email: '', password: '' },
  });

  if (auth.user) return <Navigate to={ROLE_HOME[auth.user.role]} replace />;

  const submit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await auth.login(values);
    } catch (error) {
      setServerError(errorMessage(error));
    }
  });
  const sessionError = !auth.isReady && auth.error ? auth.error : null;

  return (
    <div className="grid min-h-[100dvh] shell:grid-cols-2">
      <main className="flex flex-col justify-between gap-8 p-5 sm:p-8 xl:px-16 xl:py-12">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Brand caption="إنقاذ فائض الطعام" />
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2 text-[13px] font-semibold text-muted-foreground hover:text-primary"
            data-testid="link-return-home"
          >
            <ArrowRight className="size-4" aria-hidden="true" />
            العودة إلى الصفحة الرئيسية
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-[448px] flex-col gap-8">
          <div>
            <h1 className="text-[32px] leading-[42px]">مرحباً بعودتك</h1>
            <p className="mt-2 text-muted-foreground">
              سجّل الدخول للوصول إلى لوحة التحكم الخاصة بمنشأتك أو جمعيتك.
            </p>
          </div>
          <form
            onSubmit={submit}
            noValidate
            className="panel flex flex-col gap-5 p-5 sm:p-8"
          >
            {serverError ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-lg bg-danger-soft p-3 text-danger-ink"
                data-testid="status-login-error"
              >
                <CircleAlert
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                {serverError}
              </p>
            ) : null}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className="text-[13px] font-semibold">
                البريد الإلكتروني
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute right-3.5 top-3.5 size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  id="email"
                  type="email"
                  dir="ltr"
                  autoComplete="username"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'email-error' : undefined}
                  className="field pr-10 text-right"
                  data-testid="input-email"
                  {...register('email')}
                />
              </div>
              {errors.email ? (
                <p id="email-error" className="text-[13px] text-danger-ink">
                  {errors.email.message}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-[13px] font-semibold">
                كلمة المرور
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute right-3.5 top-3.5 size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="current-password"
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={
                    errors.password ? 'password-error' : undefined
                  }
                  className="field pl-12 pr-10 text-right"
                  data-testid="input-password"
                  {...register('password')}
                />
                <button
                  type="button"
                  className="absolute left-0 top-0 flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:text-primary"
                  aria-label={
                    showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'
                  }
                  onClick={() => setShowPassword((shown) => !shown)}
                  data-testid="button-toggle-password"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {errors.password ? (
                <p id="password-error" className="text-[13px] text-danger-ink">
                  {errors.password.message}
                </p>
              ) : null}
            </div>
            {sessionError ? (
              <div role="alert" className="text-[13px] text-danger-ink">
                <p>{errorMessage(sessionError)}</p>
                <button
                  type="button"
                  className="min-h-11 font-semibold underline"
                  onClick={auth.refetch}
                  data-testid="button-retry-session"
                >
                  إعادة الاتصال
                </button>
              </div>
            ) : null}
            <button
              type="submit"
              className="btn btn-primary w-full"
              disabled={!auth.isReady || isSubmitting}
              data-testid="button-login"
            >
              {isSubmitting ? 'جارٍ تسجيل الدخول' : 'تسجيل الدخول'}
              <LogIn className="size-4" aria-hidden="true" />
            </button>
            <p className="flex items-start gap-2.5 border-t border-border pt-4 text-[13px] text-muted-foreground">
              <ShieldCheck
                className="mt-0.5 size-4 shrink-0 text-brand-2"
                aria-hidden="true"
              />
              تُنشئ إدارة المنصة الحسابات وتفعّلها بعد التحقق من المنشآت
              والجمعيات.
            </p>
          </form>
        </div>

        <div className="flex flex-wrap justify-between gap-2 text-[13px] text-muted-foreground">
          <span>© 2026 منصة نِعمة</span>
          <span>مجانية للمطاعم والجمعيات</span>
        </div>
      </main>

      <aside className="relative hidden overflow-hidden bg-primary shell:block">
        <img
          src={assetUrl('images/hero.jpg')}
          alt=""
          className="absolute inset-0 size-full object-cover"
        />
        <div className="absolute inset-0 bg-primary/75" />
        <div className="relative flex h-full flex-col justify-end gap-6 p-10 text-primary-foreground xl:p-16">
          <span className="pill bg-card px-3.5 py-1.5 font-semibold text-primary">
            <Sprout className="size-4 text-brand-2" aria-hidden="true" />
            أثر موثّق
          </span>
          <p className="font-display text-[32px] font-bold leading-[42px]">
            ننقذ فائض اليوم، ونقلّل هدر الغد
          </p>
          <p className="max-w-md text-base text-leaf">
            من مطبخ المطعم أو صالة الأفراح إلى جمعية موثقة، بخطوات واضحة وعدد
            مؤكد عند الاستلام.
          </p>
          {impact ? (
            <dl className="grid max-w-md grid-cols-3 gap-6 border-t border-secondary pt-6">
              {[
                ['وجبة منقذة', impact.verifiedMeals, 'text-gold'] as const,
                ['عملية استلام', impact.verifiedPickups, ''] as const,
                ['جمعية خيرية', impact.participatingCharities, ''] as const,
              ].map(([label, value, color]) => (
                <div key={label} className="flex flex-col">
                  <dt className="order-2 text-[13px] text-leaf">{label}</dt>
                  <dd
                    className={`font-display text-2xl font-bold tabular-nums ${color}`}
                  >
                    {formatNumber(value)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
