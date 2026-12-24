import { and, eq } from "drizzle-orm";
import { claims, db, vehicles } from "@workspace/db";
import { HttpError } from "../lib/http-error";
import { audit } from "./audit";
import { listVehiclesOf } from "./charities";
import { expireStale } from "./expiry";

type TransportType = "bicycle" | "car" | "van" | "refrigerated";

export async function listVehicles(orgId: number) {
  await expireStale();
  return listVehiclesOf(orgId);
}

const one = async (orgId: number, id: number) => (await listVehiclesOf(orgId)).find((v) => v.id === id)!;

export async function createVehicle(orgId: number, input: { transportType: TransportType; capacity: number }, actorId: number) {
  const [created] = await db.insert(vehicles).values({ organizationId: orgId, ...input }).returning({ id: vehicles.id });
  await audit(db, actorId, "vehicle_created", "vehicle", created!.id);
  return one(orgId, created!.id);
}

export async function updateVehicle(
  orgId: number,
  id: number,
  changes: { transportType?: TransportType; capacity?: number; isActive?: boolean; isAvailable?: boolean },
  actorId: number,
) {
  await expireStale();
  await db.transaction(async (tx) => {
    const [vehicle] = await tx
      .select()
      .from(vehicles)
      .where(and(eq(vehicles.id, id), eq(vehicles.organizationId, orgId)))
      .for("update");
    if (!vehicle) throw new HttpError(404, "وسيلة النقل غير موجودة.");
    const [busy] = await tx
      .select({ id: claims.id })
      .from(claims)
      .where(and(eq(claims.vehicleId, id), eq(claims.status, "reserved")));
    const changesBooking =
      (changes.transportType && changes.transportType !== vehicle.transportType) ||
      (changes.capacity !== undefined && changes.capacity !== vehicle.capacity) ||
      (changes.isActive === false && vehicle.isActive);
    if (busy && changesBooking) throw new HttpError(409, "لا يمكن تعديل وسيلة نقل مرتبطة بحجز نشط.");
    if (Object.keys(changes).length) await tx.update(vehicles).set(changes).where(eq(vehicles.id, id));
    await audit(tx, actorId, "vehicle_updated", "vehicle", id);
  });
  return one(orgId, id);
}
