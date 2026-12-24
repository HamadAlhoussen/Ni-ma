import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getGetLandingQueryKey,
  useGetLanding,
  type Partner,
  type PublicSponsor,
} from '@workspace/api-client-react';
import {
  Camera,
  CircleCheck,
  ClipboardPlus,
  ExternalLink,
  HeartHandshake,
  LogIn,
  Menu,
  RefreshCw,
  Route,
  ShieldCheck,
  Sprout,
  UtensilsCrossed,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Brand, OrgMark } from '@/components/brand';
import { useAuth } from '@/lib/auth';
import { errorMessage } from '@/lib/errors';
import { assetUrl, formatMeals, formatNumber, safeLink } from '@/lib/format';
import { DONOR_TYPES } from '@/lib/labels';

const STEPS = [
  {
    icon: ClipboardPlus,
    title: 'انشر فائض الطعام',
    text: 'يُدخل المطعم أو صالة الأفراح تفاصيل الطعام الذي لم يُقدَّم: الكمية وشروط السلامة الغذائية والوقت المتاح للاستلام.',
  },
  {
    icon: Route,
    title: 'نحجزه مع الجمعية المناسبة',
    text: 'تستعرض الجمعيات القريبة الدفعة المتاحة، وتحجزها كاملة وفق وسيلة النقل المناسبة وقدرتها الاستيعابية.',
  },
  {
    icon: Camera,
    title: 'نستلم ونوثّق الأثر',
    text: 'يصل فريق الجمعية لاستلام الدفعة وتوثيق العدد الفعلي، فلا يُحتسب في الأثر إلا ما استُلم حقاً.',
  },
];

export function PartnerCard({ partner }: { partner: Partner }) {
  const link = safeLink(partner.link);
  return (
    <article
      className="panel flex flex-col gap-4 p-6"
      data-testid={`card-partner-${partner.id}`}
    >
      <div className="flex items-start justify-between">
        <OrgMark name={partner.name} logoUrl={partner.logoUrl} />
        {link ? (
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`صفحة ${partner.name} (نافذة جديدة)`}
            className="-ml-3 -mt-2 flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:text-primary"
            data-testid={`link-partner-${partner.id}`}
          >
            <ExternalLink className="size-4" aria-hidden="true" />
          </a>
        ) : null}
      </div>
      <div className="flex-1">
        <h3 className="font-sans text-base font-semibold">{partner.name}</h3>
        <p className="text-[13px] text-muted-foreground">
          {DONOR_TYPES[partner.donorType]}
        </p>
        {partner.description ? (
          <p className="mt-2 line-clamp-3 text-[13px] text-muted-foreground">
            {partner.description}
          </p>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
        <span className="text-[13px] text-muted-foreground">
          الوجبات المنقذة
        </span>
        <span className="font-semibold tabular-nums text-primary">
          {formatMeals(partner.verifiedMeals)}
        </span>
      </div>
    </article>
  );
}

function SponsorCard({ sponsor }: { sponsor: PublicSponsor }) {
  const link = safeLink(sponsor.websiteUrl);
  const content = (
    <>
      <OrgMark
        name={sponsor.name}
        logoUrl={sponsor.logoUrl}
        className="size-11 text-base"
      />
      <span className="min-w-0 text-base font-semibold">{sponsor.name}</span>
      {link ? (
        <ExternalLink
          className="ms-auto size-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      ) : null}
    </>
  );
  const className =
    'panel flex w-full items-center gap-3.5 p-6 sm:w-[calc(50%-12px)] lg:w-[calc(25%-18px)]';
  return link ? (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      className={`${className} transition-colors duration-150 hover:border-primary`}
      data-testid={`link-sponsor-${sponsor.id}`}
    >
      {content}
      <span className="sr-only">(نافذة جديدة)</span>
    </a>
  ) : (
    <div className={className} data-testid={`card-sponsor-${sponsor.id}`}>
      {content}
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const landing = useGetLanding({
    query: { queryKey: getGetLandingQueryKey(), refetchInterval: 5000, staleTime: 0 },
  });
  const { data } = landing;
  const [menuOpen, setMenuOpen] = useState(false);
  const partners = data?.partners ?? [];
  const sponsors = data?.sponsors ?? [];

  useEffect(() => {
    document.title = 'نِعمة | فائض مائدتك اليوم وجبة لمن يحتاجها';
  }, []);

  const links = [
    { href: '#how-it-works', label: 'كيف تعمل المنصة' },
    { href: '#impact', label: 'أثرنا' },
    ...(partners.length ? [{ href: '#partners', label: 'شركاؤنا' }] : []),
    ...(sponsors.length ? [{ href: '#sponsors', label: 'رعاتنا' }] : []),
  ];
  const accountLabel = user ? 'لوحة التحكم' : 'تسجيل الدخول';

  const stats = [
    {
      value: data?.verifiedMeals,
      label: 'وجبة تم إنقاذها',
      note: 'العدد الفعلي المؤكد عند الاستلام',
      color: 'text-gold',
    },
    {
      value: data?.verifiedPickups,
      label: 'عملية استلام ناجحة',
      note: 'دفعات استلمتها الجمعيات ووثّقتها',
      color: 'text-white',
    },
    {
      value: data?.participatingCharities,
      label: 'جمعية خيرية مشاركة',
      note: 'جمعيات موثقة تعمل عبر المنصة',
      color: 'text-white',
    },
  ];

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-card">
        <div className="container-page flex h-20 items-center justify-between gap-4">
          <Brand caption="إنقاذ فائض الطعام" />
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden items-center gap-8 shell:flex"
          >
            <a
              href="#top"
              className="flex min-h-11 items-center font-semibold text-primary"
              data-testid="link-top"
            >
              <span className="border-b-2 border-primary py-1">الرئيسية</span>
            </a>
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="flex min-h-11 items-center text-muted-foreground transition-colors hover:text-primary"
                data-testid={`link-${link.href.slice(1)}`}
              >
                {link.label}
              </a>
            ))}
          </nav>
          <Link
            to="/login"
            className="btn btn-primary px-4 sm:px-6"
            data-testid="link-login"
          >
            <LogIn className="size-4" aria-hidden="true" />
            {user ? (
              accountLabel
            ) : (
              <>
                <span className="sm:hidden">دخول</span>
                <span className="hidden sm:inline">{accountLabel}</span>
              </>
            )}
          </Link>
          <button
            type="button"
            className="btn-icon shell:hidden"
            aria-label="فتح القائمة"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((open) => !open)}
            data-testid="button-menu"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
        </div>
        {menuOpen ? (
          <nav
            id="mobile-menu"
            aria-label="التنقل الرئيسي"
            className="container-page flex flex-col border-t border-border py-2 shell:hidden"
            onKeyDown={(event) => event.key === 'Escape' && setMenuOpen(false)}
          >
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="flex min-h-11 items-center"
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </a>
            ))}
          </nav>
        ) : null}
      </header>

      <main id="top" className="flex-1">
        <section className="py-10 sm:py-16 lg:py-20">
          <div className="container-page grid items-center gap-10 shell:grid-cols-2 shell:gap-12">
            <motion.div
              className="flex flex-col items-start gap-6"
              initial={{ y: 12 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}
            >
              <span className="pill bg-leaf px-3.5 py-1.5 font-semibold">
                <Sprout className="size-4 text-primary" aria-hidden="true" />
                معاً للحد من هدر الطعام
              </span>
              <h1 className="text-[34px] font-extrabold leading-[1.35] lg:text-[44px] lg:leading-[1.35] xl:text-[56px]">
                فائض مائدتك اليوم
                <span className="block text-primary">وجبة لمن يحتاجها</span>
              </h1>
              <p className="max-w-prose text-base leading-[1.8] text-muted-foreground">
                نربط المطاعم وصالات الأفراح بجمعيات قريبة تستلم فائض الطعام،
                ونوثّق كل عملية استلام.
              </p>
              <div className="flex w-full flex-wrap gap-4 pt-2">
                <Link
                  to="/login"
                  className="btn btn-primary w-full px-7 min-[420px]:w-auto"
                  data-testid="link-cta-donor"
                >
                  <UtensilsCrossed className="size-4" aria-hidden="true" />
                  لديّ فائض طعام
                </Link>
                <Link
                  to="/login"
                  className="btn btn-outline w-full px-7 min-[420px]:w-auto"
                  data-testid="link-cta-charity"
                >
                  <HeartHandshake className="size-4" aria-hidden="true" />
                  أنا جمعية خيرية
                </Link>
              </div>
              <ul className="flex w-full flex-wrap gap-x-6 gap-y-2 border-t border-border pt-4 text-[13px] text-muted-foreground">
                <li className="flex items-center gap-2">
                  <ShieldCheck
                    className="size-4 text-brand-2"
                    aria-hidden="true"
                  />
                  جمعيات موثقة
                </li>
                <li className="flex items-center gap-2">
                  <Camera className="size-4 text-brand-2" aria-hidden="true" />
                  توثيق كل عملية استلام
                </li>
              </ul>
            </motion.div>

            <div className="relative">
              <img
                src={assetUrl('images/hero.jpg')}
                alt="متطوعو جمعية خيرية يستلمون صناديق فائض الطعام من طاقم المطعم"
                className="aspect-[1.16] max-h-[480px] w-full rounded-2xl border border-border bg-leaf object-cover"
                fetchPriority="high"
              />
              <div className="panel absolute -bottom-5 right-4 flex max-w-[calc(100%-2rem)] items-center gap-3 p-3.5 sm:right-6 sm:gap-4 sm:p-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-leaf text-primary">
                  <CircleCheck
                    className="size-5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </span>
                <div>
                  <p className="font-semibold">التبرع والاستلام مجاناً</p>
                  <p className="text-[13px] text-muted-foreground">
                    للمطاعم والصالات والجمعيات
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="impact"
          aria-labelledby="impact-title"
          aria-busy={landing.isPending}
          className="bg-primary py-12 text-primary-foreground"
        >
          <div className="container-page">
            <h2 id="impact-title" className="sr-only">
              أثرنا
            </h2>
            {landing.error && !data ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-4"
              >
                <p>تعذّر تحميل أرقام الأثر. {errorMessage(landing.error)}</p>
                <button
                  type="button"
                  className="btn border border-leaf hover:bg-secondary"
                  onClick={() => void landing.refetch()}
                  disabled={landing.isFetching}
                  data-testid="button-retry-landing"
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  إعادة المحاولة
                </button>
              </div>
            ) : (
              <dl className="grid gap-8 sm:grid-cols-3">
                {stats.map((stat, index) => (
                  <div
                    key={stat.label}
                    className={`flex flex-col ${index < 2 ? 'border-secondary max-sm:border-b max-sm:pb-6 sm:border-l sm:pl-6' : ''}`}
                  >
                    <dt className="order-2 text-base font-medium">
                      {stat.label}
                      <span className="block text-[13px] font-normal text-leaf">
                        {stat.note}
                      </span>
                    </dt>
                    <dd
                      className={`order-1 font-display text-[44px] font-extrabold leading-[1.3] tabular-nums ${stat.color}`}
                      data-testid={`text-stat-${index}`}
                    >
                      {stat.value === undefined ? (
                        <>
                          <span className="sr-only">جارٍ التحميل</span>
                          <span
                            aria-hidden="true"
                            className="my-2 block h-10 w-28 rounded-lg bg-secondary motion-safe:animate-pulse"
                          />
                        </>
                      ) : (
                        formatNumber(stat.value)
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </section>

        <section id="how-it-works" className="py-14 lg:py-20">
          <div className="container-page">
            <div className="mb-10 max-w-2xl lg:mb-14">
              <h2 className="mb-3 text-[28px] lg:text-[32px]">
                كيف تعمل منصة نِعمة
              </h2>
              <p className="text-base text-muted-foreground">
                ثلاث خطوات واضحة من المطبخ إلى المستفيدين.
              </p>
            </div>
            <ol className="grid gap-6 shell:grid-cols-3 wide:gap-8">
              {STEPS.map(({ icon: Icon, title, text }, index) => (
                <li
                  key={title}
                  className="panel flex flex-col gap-5 p-6 wide:p-8"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex size-12 items-center justify-center rounded-lg bg-leaf text-primary">
                      <Icon
                        className="size-6"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </span>
                    <span
                      className="font-display text-2xl font-bold tabular-nums text-muted-foreground"
                      aria-hidden="true"
                    >
                      {index + 1}
                    </span>
                  </div>
                  <div>
                    <h3 className="mb-2 text-xl">{title}</h3>
                    <p className="leading-[1.8] text-muted-foreground">
                      {text}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {partners.length ? (
          <section
            id="partners"
            className="border-y border-border bg-muted py-14 lg:py-16"
          >
            <div className="container-page">
              <h2 className="mb-2 text-[28px] lg:text-[32px]">
                شركاؤنا في الخير
              </h2>
              <p className="mb-10 text-muted-foreground">
                مطاعم وصالات أفراح تتبرع بفائضها عبر نِعمة.
              </p>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {partners.map((partner) => (
                  <PartnerCard key={partner.id} partner={partner} />
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {sponsors.length ? (
          <section id="sponsors" className="pt-14 lg:pt-16">
            <div className="container-page">
              <div className="mx-auto mb-10 max-w-xl text-center">
                <h2 className="mb-2 text-[28px] lg:text-[32px]">رعاة نِعمة</h2>
                <p className="text-muted-foreground">
                  مؤسسات وشركات تدعم استدامة المنصة وتساهم في تكاليف إنقاذ
                  الوجبات الموثقة.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-6">
                {sponsors.map((sponsor) => (
                  <SponsorCard key={sponsor.id} sponsor={sponsor} />
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <section
          className={`pb-14 lg:pb-16 ${partners.length || sponsors.length ? 'pt-14 lg:pt-16' : ''}`}
        >
          <div className="container-page">
            <div className="flex flex-col items-start justify-between gap-8 rounded-2xl bg-primary p-7 text-primary-foreground sm:p-12 lg:flex-row lg:items-center">
              <div className="max-w-xl">
                <h2 className="mb-3 text-[28px] lg:text-[32px]">
                  كن جزءاً من التغيير
                </h2>
                <p className="text-base text-leaf">
                  المنصة مجانية للمطاعم والجمعيات الخيرية. تفعّل الإدارة حساب
                  منشأتك بعد التحقق منها، ثم تدخل إلى لوحتك مباشرة.
                </p>
              </div>
              <Link
                to="/login"
                className="btn w-full shrink-0 bg-gold px-7 text-gold-ink hover:opacity-90 min-[420px]:w-auto"
                data-testid="link-cta-final"
              >
                {user ? 'افتح لوحة التحكم' : 'ادخل إلى حسابك'}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card pb-8 pt-12">
        <div className="container-page">
          <div className="grid gap-10 border-b border-border pb-10 md:grid-cols-3">
            <div className="flex flex-col gap-3 md:col-span-2">
              <span className="font-display text-2xl font-bold text-primary">
                نِعمة
              </span>
              <p className="text-base font-semibold">
                ننقذ فائض اليوم، ونقلّل هدر الغد
              </p>
              <p className="max-w-md text-[13px] text-muted-foreground">
                منصة إنسانية تنظّم التبرع بفائض الطعام الذي لم يُقدَّم بين
                المنشآت الغذائية والجمعيات الخيرية الموثقة.
              </p>
            </div>
            <nav aria-label="روابط سريعة">
              <h2 className="mb-2 font-sans text-sm font-semibold">
                روابط سريعة
              </h2>
              <ul className="text-[13px] text-muted-foreground">
                {links.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      className="inline-flex min-h-11 items-center hover:text-primary"
                      data-testid={`link-footer-${link.href.slice(1)}`}
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
                <li>
                  <Link
                    to="/login"
                    className="inline-flex min-h-11 items-center hover:text-primary"
                    data-testid="link-footer-login"
                  >
                    دخول المطاعم والجمعيات
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
          <p className="pt-6 text-[13px] text-muted-foreground">
            © 2026 منصة نِعمة لإنقاذ فائض الطعام. جميع الحقوق محفوظة.
          </p>
        </div>
      </footer>
    </div>
  );
}
