import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getListVehiclesQueryKey,
  useCreateVehicle,
  useListVehicles,
  useUpdateVehicle,
  type TransportType,
  type Vehicle,
  type VehicleUpdate,
} from '@workspace/api-client-react';
import { Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { TRANSPORT_ICONS } from '@/components/batch-detail';
import { FormError } from '@/components/form';
import {
  EmptyState,
  QueryView,
  Skeleton,
  StatusBadge,
} from '@/components/kit';
import { Modal } from '@/components/modal';
import { Switch } from '@/components/ui/switch';
import { REFRESH_MS, usePageTitle } from '@/hooks/use-page';
import { useSyncBatch } from '@/hooks/use-sync-batch';
import { errorMessage } from '@/lib/errors';
import { formatMeals } from '@/lib/format';
import { TRANSPORT_TYPES, vehicleStatus } from '@/lib/labels';

function VehicleForm({
  vehicle,
  onSaved,
  onClose,
}: {
  vehicle: Vehicle | null;
  onSaved: (vehicle: Vehicle) => Promise<void>;
  onClose: () => void;
}) {
  const create = useCreateVehicle();
  const update = useUpdateVehicle();
  const [type, setType] = useState<TransportType | ''>(
    vehicle?.transportType ?? '',
  );
  const [capacity, setCapacity] = useState(
    vehicle ? String(vehicle.capacity) : '',
  );
  const [error, setError] = useState<string | null>(null);
  const pending = create.isPending || update.isPending;

  const submit = async () => {
    const amount = Number(capacity);
    if (!type) return setError('اختر نوع وسيلة النقل.');
    if (!Number.isInteger(amount) || amount < 1 || amount > 100000)
      return setError('أدخل السعة عدداً صحيحاً بين 1 و 100000.');
    setError(null);
    const data = { transportType: type, capacity: amount };
    try {
      await onSaved(
        vehicle
          ? await update.mutateAsync({ id: vehicle.id, data })
          : await create.mutateAsync({ data }),
      );
      toast.success(vehicle ? 'حُفظت التغييرات' : 'أُضيفت وسيلة النقل');
      onClose();
    } catch (failure) {
      setError(errorMessage(failure));
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
      title={vehicle ? 'تعديل وسيلة النقل' : 'إضافة وسيلة نقل'}
      size="max-w-md"
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label className="flex flex-col gap-1.5 font-semibold">
          النوع
          <select
            className="field font-normal"
            value={type}
            onChange={(event) => setType(event.target.value as TransportType)}
            data-testid="select-vehicle-type"
          >
            <option value="" disabled>
              اختر النوع
            </option>
            {Object.entries(TRANSPORT_TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 font-semibold">
          السعة (عدد الوجبات)
          <input
            inputMode="numeric"
            className="field font-normal tabular-nums"
            value={capacity}
            onChange={(event) => setCapacity(event.target.value)}
            data-testid="input-vehicle-capacity"
          />
        </label>
        <FormError message={error} />
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="btn btn-outline"
            disabled={pending}
            onClick={onClose}
            data-testid="button-cancel-vehicle"
          >
            إلغاء
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={pending}
            data-testid="button-save-vehicle"
          >
            {pending ? 'جارٍ الحفظ' : 'حفظ'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Vehicles() {
  usePageTitle('وسائل النقل');
  const client = useQueryClient();
  const { refresh } = useSyncBatch();
  const [editing, setEditing] = useState<Vehicle | 'new' | null>(null);
  const update = useUpdateVehicle();
  const queryKey = getListVehiclesQueryKey();
  const query = useListVehicles({
    query: { queryKey, refetchInterval: REFRESH_MS },
  });

  const applySaved = async (saved: Vehicle) => {
    await client.cancelQueries({ queryKey });
    client.setQueryData<Vehicle[]>(queryKey, (items) =>
      items?.some((item) => item.id === saved.id)
        ? items.map((item) => (item.id === saved.id ? saved : item))
        : [...(items ?? []), saved],
    );
    refresh();
  };
  const toggle = async (id: number, data: VehicleUpdate) => {
    try {
      await applySaved(await update.mutateAsync({ id, data }));
      toast.success('حُدّثت حالة وسيلة النقل');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-[42px]">وسائل النقل</h1>
          <p className="mt-1 text-muted-foreground">
            تحدد الأنواع والسعات المتاحة الدفعات التي يمكن لجمعيتك حجزها.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary w-full sm:w-auto"
          onClick={() => setEditing('new')}
          data-testid="button-add-vehicle"
        >
          <Plus className="size-4" aria-hidden="true" />
          إضافة وسيلة نقل
        </button>
      </div>
      <QueryView query={query} skeleton={<Skeleton className="h-64" />}>
        {(vehicles) =>
          vehicles.length ? (
            <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {vehicles.map((vehicle) => {
                const Icon = TRANSPORT_ICONS[vehicle.transportType];
                const locked =
                  vehicle.isBusy ||
                  (update.isPending && update.variables?.id === vehicle.id);
                return (
                  <li
                    key={vehicle.id}
                    className={`panel flex flex-col gap-4 p-5 ${vehicle.isBusy ? 'border-gold' : ''}`}
                    data-testid={`card-vehicle-${vehicle.id}`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex size-12 shrink-0 items-center justify-center rounded-lg ${vehicle.isActive ? 'bg-leaf text-primary' : 'bg-muted text-muted-foreground'}`}
                      >
                        <Icon className="size-6" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h2 className="text-lg">
                          {TRANSPORT_TYPES[vehicle.transportType]}
                        </h2>
                        <p className="text-[13px] tabular-nums text-muted-foreground">
                          السعة: {formatMeals(vehicle.capacity)}
                        </p>
                      </div>
                      <StatusBadge status={vehicleStatus(vehicle)} />
                    </div>
                    <div className="border-y border-border py-1">
                      {(
                        [
                          ['isActive', 'مفعّلة', locked],
                          [
                            'isAvailable',
                            'متاحة الآن',
                            locked || !vehicle.isActive,
                          ],
                        ] as const
                      ).map(([field, label, disabled]) => (
                        <label
                          key={field}
                          className="flex min-h-11 items-center justify-between gap-3"
                        >
                          {label}
                          <Switch
                            dir="ltr"
                            checked={vehicle[field]}
                            disabled={disabled}
                            onCheckedChange={(value) =>
                              void toggle(vehicle.id, { [field]: value })
                            }
                            data-testid={`switch-${field}-${vehicle.id}`}
                          />
                        </label>
                      ))}
                    </div>
                    {vehicle.isBusy ? (
                      <p className="text-[13px] text-warning-ink">
                        مرتبطة بحجز نشط، ويمكن تعديلها بعد انتهائه.
                      </p>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => setEditing(vehicle)}
                        data-testid={`button-edit-vehicle-${vehicle.id}`}
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                        تعديل النوع والسعة
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="panel">
              <EmptyState
                title="لا وسائل نقل بعد"
                hint="أضف وسيلة نقل واحدة على الأقل لتظهر لك الدفعات المناسبة."
              />
            </div>
          )
        }
      </QueryView>
      {editing ? (
        <VehicleForm
          vehicle={editing === 'new' ? null : editing}
          onSaved={applySaved}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}
