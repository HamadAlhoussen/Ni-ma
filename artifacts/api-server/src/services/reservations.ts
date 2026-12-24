// The one transactional reservation service (FR-11..13, FR-31). Every writer
// locks the batch row first, so decisions on a batch are serialized.
import { and, eq, sql } from "drizzle-orm";
import { claims, db, foodBatches, organizations, vehicles } from "@workspace/db";
import { HttpError } from "../lib/http-error";
import { audit } from "./audit";
import { listActiveCharities } from "./charities";
import { expireStale } from "./expiry";
import { servesAddress } from "./matching";
import { adminIds, notify } from "./notify";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const TAKEN = "حجزت جمعية أخرى هذه الدفعة";

export async function lockBatch(tx: Tx, batchId: number) {
  const [batch] = await tx.select().from(foodBatches).where(eq(foodBatches.id, batchId)).for("update");
  if (!batch) throw new HttpError(404, "الدفعة غير موجودة.");
  return batch;
}

/** Database time, read after locks so a waiting request sees the true moment. */
export async function dbNow(tx: Tx): Promise<Date> {
  const result = await tx.execute(sql`SELECT clock_timestamp() AS now`);
  return new Date((result.rows[0] as { now: string }).now);
}

const userOf = async (tx: Tx, orgId: number) =>
  (await tx.select({ id: organizations.userId }).from(organizations).where(eq(organizations.id, orgId)))[0]!.id;

interface ReserveInput {
  batchId: number;
  charityId: number;
  vehicleId: number;
  actorId: number;
  source: "charity_app" | "admin_phone" | "admin_whatsapp";
  teamConfirmed: boolean;
}

export async function reserve(input: ReserveInput): Promise<number> {
  if (!input.teamConfirmed) throw new HttpError(400, "أكّد توفر فريق الاستلام.");
  await expireStale();
  try {
    return await db.transaction(async (tx) => {
      const batch = await lockBatch(tx, input.batchId);
      const [vehicle] = await tx.select().from(vehicles).where(eq(vehicles.id, input.vehicleId)).for("update");
      const now = await dbNow(tx);

      if (batch.isSafetyHold) throw new HttpError(409, "الدفعة معلّقة لمراجعة السلامة.");
      if (batch.status === "reserved") throw new HttpError(409, TAKEN);
      if (batch.status === "cancelled" || batch.status === "collected") {
        throw new HttpError(409, "لم تعد هذه الدفعة متاحة للحجز.");
      }
      if (batch.status === "expired" || now >= batch.pickupWindowEnd) {
        throw new HttpError(409, "انتهت مهلة استلام هذه الدفعة.");
      }
      if (now < batch.pickupWindowStart) throw new HttpError(409, "لم يبدأ وقت الاستلام بعد.");

      const [charity] = await listActiveCharities(input.charityId);
      if (!charity) throw new HttpError(403, "الجمعية غير موثّقة أو غير مفعّلة.");
      if (batch.status === "fallback") {
        // Only an admin records acceptance, and only for the selected backup.
        const backup = await backupCharityId(tx, batch.id);
        if (input.source === "charity_app" || backup !== charity.id) {
          throw new HttpError(409, "الدفعة في مسار بديل تنسقه الإدارة.");
        }
      }
      if (!servesAddress(charity.serviceAreas, batch.locationAddress)) {
        throw new HttpError(409, "موقع الاستلام خارج مناطق خدمة الجمعية.");
      }
      if (!vehicle || vehicle.organizationId !== charity.id) throw new HttpError(403, "وسيلة النقل لا تتبع هذه الجمعية.");
      if (!vehicle.isActive || !vehicle.isAvailable) throw new HttpError(409, "وسيلة النقل غير متاحة.");
      if (vehicle.transportType !== batch.requiredTransport) throw new HttpError(409, "نوع وسيلة النقل غير مطابق.");
      if (vehicle.capacity < batch.estimatedQuantity) throw new HttpError(409, "سعة وسيلة النقل لا تكفي الدفعة كاملة.");
      const [busy] = await tx
        .select({ id: claims.id })
        .from(claims)
        .where(and(eq(claims.vehicleId, vehicle.id), eq(claims.status, "reserved")));
      if (busy) throw new HttpError(409, "وسيلة النقل مرتبطة بحجز آخر.");

      const expiresAt = new Date(Math.min(now.getTime() + 20 * 60_000, batch.pickupWindowEnd.getTime()));
      const [claim] = await tx
        .insert(claims)
        .values({
          batchId: batch.id,
          charityId: charity.id,
          vehicleId: vehicle.id,
          status: "reserved",
          acceptanceSource: input.source,
          acceptedBy: input.actorId,
          reservedAt: now,
          expiresAt,
          updatedAt: now,
        })
        .returning({ id: claims.id });
      await tx.update(foodBatches).set({ status: "reserved", updatedAt: now }).where(eq(foodBatches.id, batch.id));
      await audit(tx, input.actorId, `claim_reserved_${input.source}`, "food_batch", batch.id, `claim ${claim!.id}`);
      await notify(
        tx,
        [await userOf(tx, batch.donorId), charity.userId, ...(await adminIds(tx))],
        batch.id,
        "batch_update",
        "تم تأكيد الحجز",
        `حُجزت «${batch.title}» لصالح ${charity.name}.`,
      );
      return claim!.id;
    });
  } catch (error) {
    // The partial unique indexes are the last line of defence.
    const pg = (error as { cause?: { code?: string; constraint?: string } }).cause;
    if (pg?.code === "23505") {
      throw new HttpError(409, pg.constraint === "one_active_vehicle" ? "وسيلة النقل مرتبطة بحجز آخر." : TAKEN);
    }
    throw error;
  }
}

export async function backupCharityId(tx: Pick<typeof db, "execute">, batchId: number): Promise<number | null> {
  const result = await tx.execute(sql`
    SELECT details FROM audit_logs WHERE entity_type = 'food_batch' AND entity_id = ${batchId}
      AND action = 'backup_outreach_started' ORDER BY id DESC LIMIT 1`);
  const details = (result.rows[0] as { details?: string } | undefined)?.details;
  return details ? Number(details) : null;
}

interface ReleaseInput {
  claimId: number;
  reason: string;
  isSafetyRejection: boolean;
  actorId: number;
  /** Set for a charity: it may only release its own claim. */
  charityId?: number;
}

export async function release(input: ReleaseInput): Promise<number> {
  await expireStale();
  return db.transaction(async (tx) => {
    const [found] = await tx.select().from(claims).where(eq(claims.id, input.claimId));
    if (!found || (input.charityId !== undefined && found.charityId !== input.charityId)) {
      throw new HttpError(404, "الحجز غير موجود.");
    }
    const batch = await lockBatch(tx, found.batchId);
    const now = await dbNow(tx);
    const released = await tx
      .update(claims)
      .set({ status: "cancelled", releaseReason: input.reason, releasedAt: now, updatedAt: now })
      .where(and(eq(claims.id, found.id), eq(claims.status, "reserved"), sql`${claims.expiresAt} > clock_timestamp()`))
      .returning({ id: claims.id });
    if (!released.length) throw new HttpError(409, "هذا الحجز لم يعد نشطًا.");
    await tx
      .update(foodBatches)
      .set({
        status: now < batch.pickupWindowEnd ? "available" : "expired",
        ...(input.isSafetyRejection && { isSafetyHold: true, safetyHoldReason: input.reason }),
        updatedAt: now,
      })
      .where(eq(foodBatches.id, batch.id));
    await audit(
      tx,
      input.actorId,
      input.isSafetyRejection ? "safety_hold_set" : "claim_released",
      "food_batch",
      batch.id,
      input.reason,
    );
    await notify(
      tx,
      [await userOf(tx, batch.donorId), await userOf(tx, found.charityId), ...(await adminIds(tx))],
      batch.id,
      "batch_update",
      input.isSafetyRejection ? "تعليق للسلامة" : "تم تحرير الحجز",
      input.isSafetyRejection
        ? `عُلّقت «${batch.title}» بانتظار مراجعة الإدارة: ${input.reason}`
        : `أُلغي حجز «${batch.title}»: ${input.reason}`,
    );
    return batch.id;
  });
}

export async function cancelBatch(batchId: number, reason: string, actorId: number, donorId?: number) {
  await expireStale();
  await db.transaction(async (tx) => {
    const batch = await lockBatch(tx, batchId);
    // BR-05: only the owning donor or an admin.
    if (donorId !== undefined && batch.donorId !== donorId) throw new HttpError(404, "الدفعة غير موجودة.");
    if (!["available", "reserved", "fallback"].includes(batch.status)) {
      throw new HttpError(409, "لا يمكن إلغاء دفعة مستلمة أو منتهية أو ملغاة.");
    }
    const now = await dbNow(tx);
    const cancelled = await tx
      .update(claims)
      .set({ status: "cancelled", releaseReason: reason, releasedAt: now, updatedAt: now })
      .where(and(eq(claims.batchId, batchId), eq(claims.status, "reserved")))
      .returning({ charityId: claims.charityId });
    await tx
      .update(foodBatches)
      .set({ status: "cancelled", cancelReason: reason, cancelledBy: actorId, updatedAt: now })
      .where(eq(foodBatches.id, batchId));
    await audit(tx, actorId, "batch_cancelled", "food_batch", batchId, reason);
    const recipients = [await userOf(tx, batch.donorId), ...(await adminIds(tx))];
    for (const c of cancelled) recipients.push(await userOf(tx, c.charityId));
    await notify(tx, recipients, batchId, "batch_update", "أُلغيت الدفعة", `أُلغيت «${batch.title}»: ${reason}`);
  });
}

export async function clearHold(batchId: number, note: string, actorId: number) {
  await expireStale();
  await db.transaction(async (tx) => {
    const batch = await lockBatch(tx, batchId);
    if (!batch.isSafetyHold || batch.status === "cancelled" || batch.status === "collected") {
      throw new HttpError(409, "لا يوجد تعليق سلامة للمراجعة.");
    }
    await tx
      .update(foodBatches)
      .set({ isSafetyHold: false, safetyHoldReason: null, updatedAt: await dbNow(tx) })
      .where(eq(foodBatches.id, batchId));
    await audit(tx, actorId, "safety_hold_cleared", "food_batch", batchId, note);
    await notify(tx, [await userOf(tx, batch.donorId)], batchId, "batch_update", "انتهت مراجعة السلامة", `رُفع التعليق عن «${batch.title}».`);
  });
}
