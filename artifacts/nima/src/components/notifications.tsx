import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { useQueryClient } from '@tanstack/react-query';
import {
  getListNotificationsQueryKey,
  useListNotifications,
  useMarkNotificationRead,
  type Notification,
} from '@workspace/api-client-react';
import { Bell, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, Skeleton } from '@/components/kit';
import { REFRESH_MS } from '@/hooks/use-page';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatNumber } from '@/lib/format';

export function Notifications() {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const queryKey = getListNotificationsQueryKey();
  const list = useListNotifications({
    query: { queryKey, refetchInterval: REFRESH_MS },
  });
  const markRead = useMarkNotificationRead({
    mutation: {
      onSuccess: (_result, { id }) => {
        client.setQueryData<Notification[]>(queryKey, (items) =>
          items?.map((item) =>
            item.id === id ? { ...item, isRead: true } : item,
          ),
        );
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  });
  const unread = list.data?.filter((item) => !item.isRead).length ?? 0;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        className="btn-icon relative"
        aria-label={
          unread
            ? `الإشعارات، ${formatNumber(unread)} غير مقروء`
            : 'الإشعارات'
        }
        data-testid="button-notifications"
      >
        <Bell className="size-5" strokeWidth={1.75} aria-hidden="true" />
        {unread > 0 ? (
          <span className="absolute -left-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-xs font-medium tabular-nums text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        ) : null}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          dir="rtl"
          align="end"
          sideOffset={8}
          collisionPadding={12}
          aria-label="قائمة الإشعارات"
          className="panel z-50 flex max-h-[min(520px,var(--radix-popover-content-available-height))] w-[min(380px,calc(100vw-24px))] flex-col overflow-hidden border-line-strong duration-150 data-[state=open]:animate-in data-[state=open]:fade-in"
        >
          <div className="flex items-center justify-between border-b border-border py-2 pe-2 ps-4">
            <h2 className="text-lg">الإشعارات</h2>
            <Popover.Close
              className="flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
              aria-label="إغلاق الإشعارات"
              data-testid="button-close-notifications"
            >
              <X className="size-4" aria-hidden="true" />
            </Popover.Close>
          </div>
          <div className="overflow-y-auto">
            {list.data ? (
              list.data.length ? (
                <ul className="divide-y divide-border">
                  {list.data.map((item) => (
                    <li
                      key={item.id}
                      className={`p-4 ${item.isRead ? '' : 'bg-leaf/50'}`}
                      data-testid={`row-notification-${item.id}`}
                    >
                      <p className="font-semibold">{item.title}</p>
                      <p className="text-[13px] text-muted-foreground [overflow-wrap:anywhere]">
                        {item.message}
                      </p>
                      <div className="mt-1 flex min-h-11 items-center justify-between gap-3 text-xs text-muted-foreground">
                        <time dateTime={item.createdAt}>
                          {formatDateTime(item.createdAt)}
                        </time>
                        {item.isRead ? (
                          <span>مقروء</span>
                        ) : (
                          <button
                            type="button"
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 font-semibold text-primary hover:bg-leaf disabled:opacity-60"
                            disabled={
                              markRead.isPending &&
                              markRead.variables?.id === item.id
                            }
                            onClick={() => markRead.mutate({ id: item.id })}
                            data-testid={`button-mark-read-${item.id}`}
                          >
                            <Check className="size-4" aria-hidden="true" />
                            تعليم كمقروء
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  title="لا إشعارات بعد"
                  hint="ستظهر هنا تحديثات الدفعات والتذكيرات."
                />
              )
            ) : list.error ? (
              <div role="alert" className="flex flex-col items-start gap-3 p-4">
                <p>{errorMessage(list.error)}</p>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => void list.refetch()}
                  data-testid="button-retry-notifications"
                >
                  إعادة المحاولة
                </button>
              </div>
            ) : (
              <div role="status" className="flex flex-col gap-3 p-4">
                <span className="sr-only">جارٍ تحميل الإشعارات</span>
                <Skeleton className="h-16" />
                <Skeleton className="h-16" />
              </div>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
