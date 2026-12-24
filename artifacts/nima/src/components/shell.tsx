import { useEffect, useState } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import type { Role } from '@workspace/api-client-react';
import {
  Award,
  BookmarkCheck,
  Building2,
  FileText,
  LayoutGrid,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  Truck,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { Brand, OrgMark } from '@/components/brand';
import { ErrorBoundary } from '@/components/error-boundary';
import { DashboardSkeleton, ErrorNotice } from '@/components/kit';
import { Modal } from '@/components/modal';
import { Notifications } from '@/components/notifications';
import { useAuth } from '@/lib/auth';
import { errorMessage } from '@/lib/errors';
import { formatToday } from '@/lib/format';
import { ROLE_HOME } from '@/lib/labels';

const NAV: Record<
  Role,
  { portal: string; items: { to: string; label: string; icon: LucideIcon }[] }
> = {
  donor: {
    portal: 'بوابة المتبرعين',
    items: [
      { to: '/donor', label: 'لوحة التحكم', icon: LayoutGrid },
      { to: '/donor/new', label: 'إضافة تبرع', icon: PlusCircle },
      { to: '/donor#my-donations', label: 'تبرعاتي', icon: Package },
      { to: '/donor/partner', label: 'الملف التعريفي للشريك', icon: Building2 },
      { to: '/donor#impact', label: 'الأثر المجتمعي', icon: Award },
    ],
  },
  charity: {
    portal: 'بوابة الجمعيات',
    items: [
      { to: '/charity', label: 'التبرعات المتاحة', icon: Utensils },
      { to: '/charity#reservations', label: 'حجوزاتي', icon: BookmarkCheck },
      { to: '/charity/vehicles', label: 'وسائل النقل', icon: Truck },
      { to: '/charity#impact', label: 'الأثر المجتمعي', icon: Award },
    ],
  },
  admin: {
    portal: 'الإدارة والتشغيل',
    items: [
      { to: '/admin', label: 'نظرة عامة', icon: LayoutGrid },
      {
        to: '/admin/organizations',
        label: 'المنشآت والجمعيات',
        icon: Building2,
      },
      { to: '/admin/batches', label: 'إدارة التبرعات', icon: Package },
      { to: '/admin/sponsors', label: 'الرعاة والاتفاقيات', icon: Wallet },
      { to: '/admin#activity', label: 'سجل العمليات', icon: FileText },
    ],
  },
};

/** Detail pages highlight the list they belong to. */
const SECTIONS: [RegExp, string][] = [
  [/^\/donor\/batches\//, '/donor#my-donations'],
  [/^\/charity\/claims\//, '/charity#reservations'],
  [/^\/charity\/batches\//, '/charity'],
  [/^\/admin\/batches\//, '/admin/batches'],
];

export function ProtectedShell({ role }: { role: Role }) {
  const auth = useAuth();
  const { pathname, hash } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!window.location.hash) window.scrollTo(0, 0);
  }, [pathname]);

  if (!auth.user) {
    if (auth.isLoading) {
      return (
        <main className="container-page py-10">
          <DashboardSkeleton />
        </main>
      );
    }
    if (auth.error) {
      return (
        <main className="container-page py-10">
          <ErrorNotice error={auth.error} onRetry={auth.refetch} />
        </main>
      );
    }
    return <Navigate to="/login" replace />;
  }
  if (auth.user.role !== role) {
    return <Navigate to={ROLE_HOME[auth.user.role]} replace />;
  }

  const current =
    SECTIONS.find(([pattern]) => pattern.test(pathname))?.[1] ??
    `${pathname.replace(/\/$/, '')}${hash}`;
  const { user } = auth;
  const { portal, items } = NAV[role];
  const orgName = user.organizationName ?? user.fullName;
  const subtitle =
    role === 'admin'
      ? 'إدارة المنصة'
      : user.isVerified
        ? role === 'donor'
          ? 'متبرع موثّق'
          : 'جمعية موثّقة'
        : 'بانتظار التوثيق';

  const handleLogout = async () => {
    try {
      await auth.logout();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const navigation = (
    <>
      <nav aria-label="قائمة لوحة التحكم" className="flex flex-col gap-1.5">
        {items.map(({ to, label, icon: Icon }) => {
          const active = current === to;
          return (
            <Link
              key={to}
              to={to}
              onClick={() => setMenuOpen(false)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-lg px-3.5 py-2.5 transition-colors duration-150 ${active ? 'bg-leaf font-semibold text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
              data-testid={`link-nav-${to.replace(/^\//, '').replace(/[#/]/g, '-')}`}
            >
              <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto border-t border-border pt-4">
        <button
          type="button"
          onClick={() => void handleLogout()}
          disabled={auth.isLoggingOut}
          className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3.5 py-2.5 font-semibold text-danger-ink transition-colors duration-150 hover:bg-danger-soft disabled:opacity-60"
          data-testid="button-logout"
        >
          <LogOut className="size-4" strokeWidth={1.75} aria-hidden="true" />
          {auth.isLoggingOut ? 'جارٍ الخروج' : 'تسجيل الخروج'}
        </button>
      </div>
    </>
  );

  return (
    <div className="flex min-h-[100dvh]">
      <a
        href="#workspace"
        className="btn btn-primary fixed right-4 top-4 z-50 -translate-y-24 focus:translate-y-0"
      >
        تخطَّ إلى المحتوى
      </a>
      <aside className="sticky top-0 hidden h-[100dvh] w-[220px] shrink-0 flex-col gap-6 overflow-y-auto border-l border-border bg-card p-5 shell:flex wide:w-[260px]">
        <Brand caption={portal} />
        {navigation}
      </aside>

      <Modal
        open={menuOpen}
        onOpenChange={setMenuOpen}
        title={orgName}
        description={subtitle}
        placement="right"
      >
        {navigation}
      </Modal>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-20 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className="btn-icon shell:hidden"
              aria-label="فتح القائمة"
              onClick={() => setMenuOpen(true)}
              data-testid="button-open-menu"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
            {role === 'admin' ? (
              <p className="hidden font-display text-2xl font-bold wide:block">
                مركز العمليات والتحكم
              </p>
            ) : (
              <p className="hidden text-[13px] text-muted-foreground shell:block">
                {formatToday()}
              </p>
            )}
          </div>
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <Notifications />
            <div className="flex min-w-0 items-center gap-3 border-r border-border pr-3 sm:pr-4">
              <OrgMark name={orgName} className="size-10 text-base" />
              <div className="min-w-0">
                <p
                  className="max-w-[130px] truncate font-semibold leading-tight sm:max-w-[260px]"
                  title={orgName}
                  data-testid="text-organization-name"
                >
                  {orgName}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {subtitle}
                </p>
              </div>
            </div>
          </div>
        </header>
        <main
          id="workspace"
          tabIndex={-1}
          className="flex w-full max-w-[1284px] flex-col gap-8 px-4 py-6 focus:outline-none sm:p-8"
        >
          <ErrorBoundary resetKey={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
