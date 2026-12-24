// Manual outreach (FR-10, FR-14, FR-28). Opening a WhatsApp link records nothing.
import { eq, sql } from "drizzle-orm";
import { db, foodBatches } from "@workspace/db";
import { APP_TIMEZONE } from "../lib/env";
import { HttpError } from "../lib/http-error";
import { audit } from "./audit";
import { candidatesFor } from "./charities";
import { expireStale } from "./expiry";
import { backupCharityId, dbNow, lockBatch } from "./reservations";
import { rows } from "./queries";

const when = (d: Date) =>
  new Intl.DateTimeFormat("ar-SY-u-nu-latn", { timeZone: APP_TIMEZONE, day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);

const message = (phone: string, lines: string[]) => {
  const text = lines.join("\n");
  return { text, url: `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}` };
};

interface Info {
  id: number; title: string; donorName: string; foodType: string; estimatedQuantity: number;
  locationAddress: string; latitude: number; longitude: number; coordinatorPhone: string;
  requiredTransport: string; status: string; isSafetyHold: boolean;
  publishedAt: string; pickupWindowStart: string; pickupWindowEnd: string;
}

const FOOD: Record<string, string> = { packaged: "أغذية مغلفة", dry: "أغذية جافة", bakery: "مخبوزات", cooked: "وجبات مطبوخة" };

function details(b: Info) {
  return [
    `رقم الدفعة: ${b.id}`,
    `الدفعة: ${b.title} (${FOOD[b.foodType]})`,
    `المتبرع: ${b.donorName}`,
    `الكمية التقديرية: ${b.estimatedQuantity} وجبة`,
    `الموقع: ${b.locationAddress}`,
    `الخريطة: https://www.google.com/maps/search/?api=1&query=${b.latitude},${b.longitude}`,
    `نافذة الاستلام: ${when(new Date(b.pickupWindowStart))} حتى ${when(new Date(b.pickupWindowEnd))}`,
    `هاتف المنسق: ${b.coordinatorPhone}`,
  ];
}

async function info(batchId: number): Promise<Info> {
  const [b] = await rows<Info>(sql`
    SELECT b.id::int, b.title, o.name AS "donorName", b.food_type AS "foodType",
      b.estimated_quantity AS "estimatedQuantity", b.location_address AS "locationAddress",
      b.latitude::float8, b.longitude::float8, b.coordinator_phone AS "coordinatorPhone",
      b.required_transport AS "requiredTransport", b.status, b.is_safety_hold AS "isSafetyHold",
      b.published_at AS "publishedAt", b.pickup_window_start AS "pickupWindowStart",
      b.pickup_window_end AS "pickupWindowEnd"
    FROM food_batches b JOIN organizations o ON o.id = b.donor_id WHERE b.id = ${batchId}`);
  if (!b) throw new HttpError(404, "الدفعة غير موجودة.");
  return b;
}

/** The clock starts when the published batch becomes collectable, and survives releases. */
const outreachStart = (b: Info) =>
  new Date(Math.max(new Date(b.publishedAt).getTime(), new Date(b.pickupWindowStart).getTime()));

export async function coordination(batchId: number) {
  await expireStale();
  const b = await info(batchId);
  const now = new Date();
  const start = outreachStart(b);
  const minutes = (now.getTime() - start.getTime()) / 60_000;
  const open = (b.status === "available" || b.status === "fallback") && !b.isSafetyHold && new Date(b.pickupWindowEnd) > now;
  const stage = !open ? "stopped" : minutes < 0 ? "not_started" : minutes < 5 ? "nearest_two" : minutes < 10 ? "all_eligible" : "backup";
  const backup = b.status === "fallback" ? await backupCharityId(db, batchId) : null;
  const candidates = open ? await candidatesFor(b) : [];

  const [claim] = await rows<{ id: number; expiresAt: string; name: string; phone: string }>(sql`
    SELECT c.id::int, c.expires_at AS "expiresAt", o.name, o.official_phone AS phone
    FROM claims c JOIN organizations o ON o.id = c.charity_id
    WHERE c.batch_id = ${batchId} AND c.status = 'reserved' AND c.expires_at > now()`);

  return {
    candidates: candidates.map((c, index) => ({
      charityId: c.id,
      name: c.name,
      officialPhone: c.officialPhone,
      contactPerson: c.contactPerson,
      distanceKm: c.distanceKm,
      vehicles: c.vehicles,
      inCurrentWave:
        b.status === "fallback" ? c.id === backup : (stage === "nearest_two" && index < 2) || stage === "all_eligible",
      request: message(c.officialPhone, [
        `السلام عليكم ${c.name}، طلب استلام من منصة نِعمة:`,
        ...details(b),
        "يرجى عدم إرسال الفريق قبل تأكيد الحجز",
      ]),
    })),
    assignment: claim
      ? message(claim.phone, [
          `تكليف استلام مؤكد من منصة نِعمة إلى ${claim.name}:`,
          `رقم الحجز: ${claim.id}`,
          ...details(b),
          `ينتهي الحجز: ${when(new Date(claim.expiresAt))}`,
        ])
      : null,
    outreachStage: stage,
    outreachStartedAt: start,
    canStartBackup: b.status === "available" && stage === "backup" && candidates.length > 0,
    backupCharityId: backup,
    serverTime: now,
  };
}

export async function startBackup(batchId: number, charityId: number, actorId: number) {
  await expireStale();
  const candidates = await candidatesFor(await info(batchId));
  await db.transaction(async (tx) => {
    const batch = await lockBatch(tx, batchId);
    const now = await dbNow(tx);
    const start = Math.max(batch.publishedAt.getTime(), batch.pickupWindowStart.getTime());
    if (batch.status !== "available" || batch.isSafetyHold || now >= batch.pickupWindowEnd) {
      throw new HttpError(409, "لا يمكن بدء المسار البديل لهذه الدفعة.");
    }
    if (now.getTime() < start + 10 * 60_000) throw new HttpError(409, "المسار البديل متاح بعد 10 دقائق من بدء التواصل.");
    if (!candidates.some((c) => c.id === charityId)) throw new HttpError(409, "الجمعية المختارة غير مؤهلة.");
    await tx.update(foodBatches).set({ status: "fallback", updatedAt: now }).where(eq(foodBatches.id, batchId));
    await audit(tx, actorId, "backup_outreach_started", "food_batch", batchId, String(charityId));
  });
}
