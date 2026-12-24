import type { ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

const PLACEMENT = {
  center:
    'left-1/2 top-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border data-[state=open]:fade-in',
  left: 'inset-y-0 left-0 w-full max-w-[520px] border-r data-[state=open]:slide-in-from-left',
  right:
    'inset-y-0 right-0 w-[min(300px,calc(100%-3rem))] border-l data-[state=open]:slide-in-from-right',
};

/** Escape closes it and Radix returns focus to the trigger. */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  placement = 'center',
  size = 'max-w-2xl',
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  placement?: keyof typeof PLACEMENT;
  size?: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-foreground/45 duration-200 data-[state=open]:animate-in data-[state=open]:fade-in" />
        <Dialog.Content
          dir="rtl"
          {...(description ? {} : { 'aria-describedby': undefined })}
          onInteractOutside={(event) => {
            if (placement === 'center') event.preventDefault();
          }}
          className={`fixed z-50 flex flex-col overflow-hidden border-border bg-card duration-250 data-[state=open]:animate-in focus:outline-none ${PLACEMENT[placement]} ${placement === 'center' ? size : ''}`}
        >
          <div className="flex items-start justify-between gap-4 border-b border-border p-5">
            <div className="min-w-0">
              <Dialog.Title className="text-xl leading-7 [overflow-wrap:anywhere]">
                {title}
              </Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-1 text-[13px] text-muted-foreground">
                  {description}
                </Dialog.Description>
              ) : null}
            </div>
            <Dialog.Close
              className="btn-icon"
              aria-label="إغلاق"
              data-testid="button-close-dialog"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5">
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
