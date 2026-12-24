import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetAdminDashboardQueryKey,
  getGetLandingQueryKey,
  getListOrganizationsQueryKey,
  useListOrganizations,
  useSetOrganizationStatus,
  useUpdateOrganization,
  useVerifyOrganization,
  type Organization,
} from '@workspace/api-client-react';
import {
  BadgeCheck,
  Ban,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { OrgMark } from '@/components/brand';
import {
  EmptyState,
  QueryView,
  RecordTable,
  Skeleton,
  StatusBadge,
  type Column,
} from '@/components/kit';
import { Modal } from '@/components/modal';
import { OrganizationForm } from '@/components/organization-form';
import { Switch } from '@/components/ui/switch';
import { REFRESH_MS, usePageTitle } from '@/hooks/use-page';
import { errorMessage } from '@/lib/errors';
import { counted, formatDate, safeLink } from '@/lib/format';
import { DONOR_TYPES, ORG_TYPES, USER_STATUS, type Status } from '@/lib/labels';

type Action = 'verify' | 'activate' | 'block';

const ACTIONS: Record<
  Action,
  { title: string; text: string; confirm: string; done: string }
> = {
  verify: {
    title: 'توثيق المنشأة؟',
    text: 'أكّد أنك تحققت من هوية المنشأة وبيانات التواصل. يُسجَّل التوثيق باسمك.',
    confirm: 'تأكيد التوثيق',
    done: 'تم توثيق المنشأة',
  },
  activate: {
    title: 'تفعيل الحساب؟',
    text: 'سيتمكن صاحب الحساب من تسجيل الدخول.',
    confirm: 'تفعيل الحساب',
    done: 'تم تفعيل الحساب',
  },
  block: {
    title: 'حظر الحساب؟',
    text: 'لن يتمكن صاحب الحساب من استخدام المنصة حتى تعيد تفعيله.',
    confirm: 'حظر الحساب',
    done: 'تم حظر الحساب',
  },
};

const verification = (org: Organization): Status =>
  org.isVerified
    ? { label: 'موثّقة', tone: 'green' }
    : { label: 'غير موثّقة', tone: 'gold' };

const orgKind = (org: Organization) =>
  org.donorType
    ? (DONOR_TYPES[org.donorType] ?? ORG_TYPES[org.orgType])
    : ORG_TYPES[org.orgType];

const Phone = ({ value }: { value: string }) => (
  <a
    href={`tel:${value}`}
    className="inline-flex min-h-11 items-center tabular-nums text-primary hover:underline"
  >
    <bdi dir="ltr">{value}</bdi>
  </a>
);

const STATUS_FILTERS: Record<string, (org: Organization) => boolean> = {
  unverified: (org) => !org.isVerified,
  pending: (org) => org.userStatus === 'pending',
  active: (org) => org.userStatus === 'active',
  blocked: (org) => org.userStatus === 'blocked',
  rejected: (org) => org.userStatus === 'rejected',
};

function Details({
  org,
  onEdit,
  onAction,
  onFeature,
  isFeaturing,
}: {
  org: Organization;
  onEdit: () => void;
  onAction: (action: Action) => void;
  onFeature: (featured: boolean) => void;
  isFeaturing: boolean;
}) {
  const link = safeLink(org.socialLink);
  const rows: [string, React.ReactNode][] = [
    ['النوع', orgKind(org)],
    ['جهة الاتصال', org.contactPerson],
    ['الهاتف الرسمي', <Phone key="phone" value={org.officialPhone} />],
    ['العنوان', org.address],
    [
      'الإحداثيات',
      <bdi key="geo" dir="ltr" className="tabular-nums">
        {org.latitude}, {org.longitude}
      </bdi>,
    ],
    ...(org.orgType === 'charity'
      ? [
          ['مناطق الخدمة', org.serviceAreas || 'غير محددة'] as [
            string,
            React.ReactNode,
          ],
        ]
      : []),
    ['نبذة', org.description || 'لم تُضف'],
    [
      'الرابط الرسمي',
      link ? (
        <a
          key="link"
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 text-primary hover:underline"
        >
          فتح الرابط
          <ExternalLink className="size-4" aria-hidden="true" />
          <span className="sr-only">(نافذة جديدة)</span>
        </a>
      ) : (
        'لم يُضف'
      ),
    ],
  ];
  const account: [string, React.ReactNode][] = [
    ['الاسم', org.userFullName],
    ['البريد', <bdi key="email">{org.userEmail}</bdi>],
    ['الهاتف', <Phone key="user-phone" value={org.userPhone} />],
  ];
  const list = (items: [string, React.ReactNode][]) => (
    <dl className="divide-y divide-border">
      {items.map(([label, value]) => (
        <div
          key={label}
          className="grid min-h-11 grid-cols-[110px_1fr] items-center gap-3 py-1.5"
        >
          <dt className="text-[13px] text-muted-foreground">{label}</dt>
          <dd className="min-w-0 [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <OrgMark name={org.name} logoUrl={org.logoUrl} />
        <StatusBadge status={verification(org)} />
        <StatusBadge status={USER_STATUS[org.userStatus]} />
      </div>
      {org.isVerified && org.verifiedAt ? (
        <p className="text-[13px] text-muted-foreground">
          وُثّقت في {formatDate(org.verifiedAt)}
          {org.verifiedByName ? ` بواسطة ${org.verifiedByName}` : ''}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="btn btn-outline px-4"
          onClick={onEdit}
          data-testid="button-edit-organization"
        >
          <Pencil className="size-4" aria-hidden="true" />
          تعديل
        </button>
        {org.isVerified ? null : (
          <button
            type="button"
            className="btn btn-primary px-4"
            onClick={() => onAction('verify')}
            data-testid="button-verify-organization"
          >
            <BadgeCheck className="size-4" aria-hidden="true" />
            توثيق
          </button>
        )}
        {org.userStatus === 'active' ? null : (
          <button
            type="button"
            className="btn btn-primary px-4"
            onClick={() => onAction('activate')}
            data-testid="button-activate-organization"
          >
            <UserCheck className="size-4" aria-hidden="true" />
            تفعيل الحساب
          </button>
        )}
        {org.userStatus === 'blocked' ? null : (
          <button
            type="button"
            className="btn btn-danger px-4"
            onClick={() => onAction('block')}
            data-testid="button-block-organization"
          >
            <Ban className="size-4" aria-hidden="true" />
            حظر الحساب
          </button>
        )}
      </div>

      {org.orgType === 'donor' ? (
        <section className="rounded-lg border border-border bg-background p-4">
          <div className="flex min-h-11 items-center justify-between gap-4">
            <label htmlFor="org-featured" className="font-semibold">
              بطاقة الشريك في الصفحة العامة
            </label>
            <span className="flex size-11 items-center justify-center">
              <Switch
                id="org-featured"
                dir="ltr"
                checked={org.isFeatured}
                disabled={isFeaturing}
                onCheckedChange={onFeature}
                data-testid="switch-featured"
              />
            </span>
          </div>
          <p className="text-[13px] text-muted-foreground">
            موافقة المتبرع على الظهور:{' '}
            <strong
              className={
                org.publicDisplayConsent ? 'text-primary' : 'text-warning-ink'
              }
              data-testid="text-consent"
            >
              {org.publicDisplayConsent ? 'ممنوحة' : 'غير ممنوحة'}
            </strong>
            {org.publicDisplayConsent
              ? ''
              : '. لا تظهر البطاقة للعامة قبل موافقته.'}
          </p>
        </section>
      ) : null}

      <section>
        <h3 className="mb-2 text-lg">بيانات المنشأة</h3>
        {list(rows)}
      </section>
      <section>
        <h3 className="mb-2 text-lg">حساب الدخول</h3>
        {list(account)}
      </section>
    </div>
  );
}

export default function Organizations() {
  usePageTitle('المنشآت والجمعيات');
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [formFor, setFormFor] = useState<Organization | 'new' | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const listKey = getListOrganizationsQueryKey();
  const organizations = useListOrganizations({
    query: { queryKey: listKey, refetchInterval: REFRESH_MS },
  });
  const verify = useVerifyOrganization();
  const setStatus = useSetOrganizationStatus();
  const feature = useUpdateOrganization();
  const selected =
    organizations.data?.find((org) => org.id === selectedId) ?? null;

  const search = params.get('q') ?? '';
  const type = params.get('type') ?? '';
  const status = params.get('status') ?? '';
  const setParam = (key: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const applySaved = async (saved: Organization) => {
    // A poll that started before the change must not overwrite it.
    await client.cancelQueries({ queryKey: listKey });
    client.setQueryData<Organization[]>(listKey, (current) => {
      if (!current) return current;
      return current.some((org) => org.id === saved.id)
        ? current.map((org) => (org.id === saved.id ? saved : org))
        : [saved, ...current];
    });
    for (const queryKey of [
      listKey,
      getGetAdminDashboardQueryKey(),
      getGetLandingQueryKey(),
    ])
      void client.invalidateQueries({ queryKey });
  };

  const isActing = verify.isPending || setStatus.isPending;
  const runAction = async () => {
    if (!action || !selected) return;
    setActionError(null);
    try {
      const saved =
        action === 'verify'
          ? await verify.mutateAsync({ id: selected.id })
          : await setStatus.mutateAsync({
              id: selected.id,
              data: { status: action === 'activate' ? 'active' : 'blocked' },
            });
      await applySaved(saved);
      toast.success(ACTIONS[action].done);
      setAction(null);
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  const setFeatured = async (isFeatured: boolean) => {
    if (!selected) return;
    try {
      await applySaved(
        await feature.mutateAsync({ id: selected.id, data: { isFeatured } }),
      );
      toast.success(isFeatured ? 'فُعّلت بطاقة الشريك' : 'أُوقفت بطاقة الشريك');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const columns: Column<Organization>[] = [
    {
      label: 'المنشأة',
      render: (org) => (
        <>
          <span className="block font-semibold">{org.name}</span>
          <span className="text-xs text-muted-foreground">{orgKind(org)}</span>
        </>
      ),
    },
    { label: 'جهة الاتصال', render: (org) => org.contactPerson },
    {
      label: 'الهاتف',
      render: (org) => (
        <bdi dir="ltr" className="whitespace-nowrap tabular-nums">
          {org.officialPhone}
        </bdi>
      ),
    },
    {
      label: 'التوثيق',
      render: (org) => <StatusBadge status={verification(org)} />,
    },
    {
      label: 'الحساب',
      render: (org) => <StatusBadge status={USER_STATUS[org.userStatus]} />,
    },
    {
      label: 'التفاصيل',
      render: (org) => (
        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 items-center font-semibold text-primary hover:underline"
          aria-label={`عرض تفاصيل ${org.name}`}
          onClick={() => setSelectedId(org.id)}
          data-testid={`button-view-organization-${org.id}`}
        >
          عرض
        </button>
      ),
    },
  ];

  const matches = (org: Organization) => {
    if (type && org.orgType !== type) return false;
    if (status && !(STATUS_FILTERS[status]?.(org) ?? true)) return false;
    const needle = search.trim().toLowerCase();
    return (
      !needle ||
      [
        org.name,
        org.contactPerson,
        org.officialPhone,
        org.address,
        org.userFullName,
        org.userEmail,
      ].some((value) => value.toLowerCase().includes(needle))
    );
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-[42px]">المنشآت والجمعيات</h1>
          <p className="mt-1 text-muted-foreground">
            أنشئ الحسابات ووثّق المنشآت وتحكّم بالوصول.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary w-full sm:w-auto"
          onClick={() => setFormFor('new')}
          data-testid="button-create-organization"
        >
          <Plus className="size-4" aria-hidden="true" />
          إضافة منشأة
        </button>
      </div>

      <section
        aria-label="البحث والتصفية"
        className="panel grid gap-3 p-4 lg:grid-cols-[2fr_1fr_1fr]"
      >
        <div className="relative">
          <Search
            className="pointer-events-none absolute right-3.5 top-3.5 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="البحث في المنشآت"
            placeholder="ابحث بالاسم أو الهاتف أو البريد"
            className="field pr-10"
            value={search}
            onChange={(event) => setParam('q', event.target.value)}
            data-testid="input-search"
          />
        </div>
        <select
          aria-label="نوع الجهة"
          className="field"
          value={type}
          onChange={(event) => setParam('type', event.target.value)}
          data-testid="select-type"
        >
          <option value="">نوع الجهة: الكل</option>
          <option value="donor">المتبرعون</option>
          <option value="charity">الجمعيات</option>
        </select>
        <select
          aria-label="الحالة"
          className="field"
          value={status}
          onChange={(event) => setParam('status', event.target.value)}
          data-testid="select-status"
        >
          <option value="">الحالة: الكل</option>
          <option value="unverified">غير موثّقة</option>
          <option value="pending">حساب بانتظار التفعيل</option>
          <option value="active">حساب مفعّل</option>
          <option value="blocked">حساب محظور</option>
          <option value="rejected">حساب مرفوض</option>
        </select>
      </section>

      <QueryView
        query={organizations}
        skeleton={
          <div role="status">
            <span className="sr-only">جارٍ تحميل المنشآت</span>
            <Skeleton className="h-96" />
          </div>
        }
      >
        {(data) => {
          const rows = data.filter(matches);
          return (
            <section className="panel overflow-hidden">
              <p
                role="status"
                className="border-b border-border px-5 py-3.5 text-[13px] tabular-nums text-muted-foreground"
              >
                {rows.length
                  ? counted(rows.length, {
                      one: 'منشأة واحدة',
                      two: 'منشأتان',
                      few: 'منشآت',
                      many: 'منشأة',
                    })
                  : 'لا نتائج'}
              </p>
              {rows.length ? (
                <RecordTable
                  caption="المنشآت والجمعيات"
                  columns={columns}
                  rows={rows}
                />
              ) : data.length ? (
                <EmptyState
                  title="لا منشآت تطابق البحث"
                  action={
                    <button
                      type="button"
                      className="btn btn-outline mt-2"
                      onClick={() => setParams({}, { replace: true })}
                      data-testid="button-clear-search"
                    >
                      مسح البحث والتصفية
                    </button>
                  }
                />
              ) : (
                <EmptyState
                  title="لا منشآت مسجّلة بعد"
                  hint="أضف أول متبرع أو جمعية مع حساب الدخول الخاص بها."
                />
              )}
            </section>
          );
        }}
      </QueryView>

      <Modal
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        title={selected?.name ?? 'تفاصيل المنشأة'}
        placement="left"
      >
        {selected ? (
          <Details
            org={selected}
            onEdit={() => setFormFor(selected)}
            onAction={(next) => {
              setActionError(null);
              setAction(next);
            }}
            onFeature={(value) => void setFeatured(value)}
            isFeaturing={feature.isPending}
          />
        ) : null}
      </Modal>

      <Modal
        open={formFor !== null}
        onOpenChange={(open) => {
          if (!open) setFormFor(null);
        }}
        title={formFor === 'new' ? 'إضافة منشأة' : 'تعديل بيانات المنشأة'}
        description={
          formFor === 'new'
            ? 'تُنشأ المنشأة مع حساب دخول لمسؤولها.'
            : undefined
        }
      >
        {formFor ? (
          <OrganizationForm
            organization={formFor === 'new' ? null : formFor}
            onCancel={() => setFormFor(null)}
            onSaved={(saved) => {
              void applySaved(saved);
              toast.success(
                formFor === 'new' ? 'أُضيفت المنشأة وحسابها' : 'حُفظت التغييرات',
              );
              setFormFor(null);
              setSelectedId(saved.id);
            }}
          />
        ) : null}
      </Modal>

      <Modal
        open={action !== null && selected !== null}
        onOpenChange={(open) => {
          if (!open && !isActing) setAction(null);
        }}
        title={action ? ACTIONS[action].title : 'تأكيد'}
        description={selected?.name}
        size="max-w-md"
      >
        {action ? (
          <>
            <p>{ACTIONS[action].text}</p>
            {actionError ? (
              <p
                role="alert"
                className="mt-4 rounded-lg bg-danger-soft p-3 text-danger-ink"
                data-testid="status-action-error"
              >
                {actionError}
              </p>
            ) : null}
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="btn btn-outline"
                disabled={isActing}
                onClick={() => setAction(null)}
                data-testid="button-cancel-action"
              >
                تراجع
              </button>
              <button
                type="button"
                className={`btn ${action === 'block' ? 'btn-danger' : 'btn-primary'}`}
                disabled={isActing}
                onClick={() => void runAction()}
                data-testid="button-confirm-action"
              >
                {isActing ? 'جارٍ التنفيذ' : ACTIONS[action].confirm}
              </button>
            </div>
          </>
        ) : null}
      </Modal>
    </>
  );
}
