import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getGetBatchQueryKey,
  useGetBatch,
  useReserveBatch,
  type Vehicle,
} from '@workspace/api-client-react';
import { toast } from 'sonner';
import { TRANSPORT_ICONS } from '@/components/batch-detail';
import { FormError } from '@/components/form';
import { QueryView, Skeleton } from '@/components/kit';
import { Modal } from '@/components/modal';
import { REFRESH_MS } from '@/hooks/use-page';
import { useSyncBatch } from '@/hooks/use-sync-batch';
import { errorMessage } from '@/lib/errors';
import { formatMeals } from '@/lib/format';
import { TRANSPORT_TYPES } from '@/lib/labels';

export function VehiclePicker({
  vehicles,
  value,
  onChange,
}: {
  vehicles: Vehicle[];
  value: number | null;
  onChange: (id: number) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">وسيلة النقل</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {vehicles.map((vehicle) => {
          const Icon = TRANSPORT_ICONS[vehicle.transportType];
          return (
            <label
              key={vehicle.id}
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-border bg-background px-3 has-[:checked]:border-primary has-[:checked]:bg-leaf"
            >
              <input
                type="radio"
                name="vehicle"
                className="size-4 accent-primary"
                checked={value === vehicle.id}
                onChange={() => onChange(vehicle.id)}
                data-testid={`radio-vehicle-${vehicle.id}`}
              />
              <Icon className="size-5 text-primary" aria-hidden="true" />
              <span>
                <span className="block font-semibold">
                  {TRANSPORT_TYPES[vehicle.transportType]}
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  السعة: {formatMeals(vehicle.capacity)}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function CheckRow({
  checked,
  onChange,
  children,
  testId,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
  testId: string;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input
        type="checkbox"
        className="size-5 shrink-0 accent-primary"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        data-testid={testId}
      />
      <span>{children}</span>
    </label>
  );
}

/** Mount only while open; it lives outside lists so polling cannot close it. */
export function ReserveDialog({
  batchId,
  onClose,
}: {
  batchId: number;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { apply, refresh } = useSyncBatch();
  const reserve = useReserveBatch();
  const query = useGetBatch(batchId, {
    query: {
      queryKey: getGetBatchQueryKey(batchId),
      refetchInterval: REFRESH_MS,
    },
  });
  const [vehicleId, setVehicleId] = useState<number | null>(null);
  const [fullQuantity, setFullQuantity] = useState(false);
  const [teamReady, setTeamReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (vehicle: number) => {
    setError(null);
    try {
      const detail = await reserve.mutateAsync({
        id: batchId,
        data: { vehicleId: vehicle, teamConfirmed: true },
      });
      await apply(detail);
      toast.success('تم حجز الدفعة لجمعيتك');
      onClose();
      if (detail.claim) navigate(`/charity/claims/${detail.claim.id}`);
    } catch (failure) {
      setError(errorMessage(failure));
      refresh();
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !reserve.isPending) onClose();
      }}
      title="حجز الدفعة كاملة"
      description={query.data?.batch.title}
      size="max-w-lg"
    >
      <div className="flex flex-col gap-5">
        <FormError message={error} />
        <QueryView query={query} skeleton={<Skeleton className="h-52" />}>
          {(detail) => {
            const vehicles = detail.eligibleVehicles;
            const selected = vehicles.some((item) => item.id === vehicleId)
              ? vehicleId
              : null;
            if (!detail.canReserve) {
              return (
                <p className="rounded-lg bg-warning-soft p-4 text-warning-ink">
                  {detail.reserveBlockedReason ??
                    'لا يمكن حجز هذه الدفعة حالياً.'}
                </p>
              );
            }
            return (
              <form
                className="flex flex-col gap-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (selected !== null) void submit(selected);
                }}
              >
                {vehicles.length ? (
                  <VehiclePicker
                    vehicles={vehicles}
                    value={selected}
                    onChange={setVehicleId}
                  />
                ) : (
                  <p className="rounded-lg bg-warning-soft p-4 text-warning-ink">
                    لا وسيلة نقل متاحة تناسب هذه الدفعة.
                  </p>
                )}
                <div>
                  <CheckRow
                    checked={fullQuantity}
                    onChange={setFullQuantity}
                    testId="checkbox-full-quantity"
                  >
                    نستلم الكمية كاملة:{' '}
                    {formatMeals(detail.batch.estimatedQuantity)}
                  </CheckRow>
                  <CheckRow
                    checked={teamReady}
                    onChange={setTeamReady}
                    testId="checkbox-team-ready"
                  >
                    فريقنا جاهز للاستلام ضمن الموعد
                  </CheckRow>
                </div>
                <button
                  type="submit"
                  className="btn btn-primary w-full"
                  disabled={
                    selected === null ||
                    !fullQuantity ||
                    !teamReady ||
                    reserve.isPending
                  }
                  data-testid="button-confirm-reservation"
                >
                  {reserve.isPending ? 'جارٍ الحجز' : 'تأكيد الحجز'}
                </button>
              </form>
            );
          }}
        </QueryView>
      </div>
    </Modal>
  );
}
