import { sql } from "drizzle-orm";
import { db, foodBatches, foodSafetyChecklists } from "@workspace/db";
import { HttpError } from "../lib/http-error";
import type { AuthUser } from "../middlewares/auth";
import { audit } from "./audit";
import { candidatesFor, listVehiclesOf, listActiveCharities } from "./charities";
import { eligibleVehicles, distanceKm, servesAddress } from "./matching";
import { adminIds, notify } from "./notify";
import { listBatches, rows } from "./queries";
import { ownedImage } from "./uploads";

export interface NewDonation {
  title: string;
  foodType: "packaged" | "dry" | "bakery" | "cooked";
  description?: string;
  estimatedQuantity: number;
  imageRef?: string;
  address: string;
  latitude: number;
  longitude: number;
  coordinatorPhone: string;
  pickupWindowStart: Date;
  pickupWindowEnd: Date;
  requiredTransport: "bicycle" | "car" | "van" | "refrigerated";
  checklist: {
    packagingCondition: string;
    storageMethod: string;
    prepTime?: Date;
    allergens?: string;
    allergensUnknown: boolean;
    isPreviouslyServed: boolean;
    isUnopened: boolean;
    properStorage: boolean;
    withinSafeTime: boolean;
  };
}

export async function donationDefaults(orgId: number) {
  const [row] = await rows(sql`
    SELECT o.address, o.latitude::float8, o.longitude::float8, o.official_phone AS "coordinatorPhone"
    FROM organizations o WHERE o.id = ${orgId}`);
  return row;
}

/** Publishing is the donor's approval (FR-05); batch and checklist commit together. */
export async function createDonation(input: NewDonation, user: AuthUser): Promise<number> {
  const donorId = user.organizationId!;
  const c = input.checklist;
  const now = new Date();
  const fail = (message: string) => {
    throw new HttpError(400, message);
  };
  if (input.title.trim().length < 3) fail("أدخل عنوانًا واضحًا للدفعة.");
  if (input.address.trim().length < 3) fail("أدخل عنوان الاستلام.");
  if (input.pickupWindowEnd <= input.pickupWindowStart) fail("يجب أن تكون نهاية الاستلام بعد بدايته.");
  if (input.pickupWindowEnd <= now) fail("مهلة الاستلام انتهت. اختر وقتًا لاحقًا.");
  if (c.isPreviouslyServed) fail("لا يمكن التبرع بطعام سبق تقديمه.");
  if (!c.isUnopened || !c.properStorage || !c.withinSafeTime) fail("يجب تأكيد جميع إقرارات السلامة.");
  if (!c.packagingCondition.trim() || !c.storageMethod.trim()) fail("أدخل حالة التغليف وطريقة الحفظ.");
  if (input.foodType === "cooked" && !c.prepTime) fail("أدخل وقت التحضير للطعام المطبوخ.");
  if (c.prepTime && c.prepTime > now) fail("وقت التحضير لا يمكن أن يكون في المستقبل.");
  if (!c.allergensUnknown && !c.allergens?.trim()) fail("اذكر مسببات الحساسية أو حدد أنها غير معروفة.");
  const imageUrl = input.imageRef ? ownedImage(donorId, input.imageRef) : null;

  return db.transaction(async (tx) => {
    const [batch] = await tx
      .insert(foodBatches)
      .values({
        donorId,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        imageUrl,
        foodType: input.foodType,
        estimatedQuantity: input.estimatedQuantity,
        pickupWindowStart: input.pickupWindowStart,
        pickupWindowEnd: input.pickupWindowEnd,
        requiredTransport: input.requiredTransport,
        status: "available",
        locationAddress: input.address.trim(),
        latitude: String(input.latitude),
        longitude: String(input.longitude),
        coordinatorPhone: input.coordinatorPhone,
        publishedAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: foodBatches.id });
    const id = batch!.id;
    await tx.insert(foodSafetyChecklists).values({
      batchId: id,
      isUnopened: c.isUnopened,
      properStorage: c.properStorage,
      withinSafeTime: c.withinSafeTime,
      prepTime: c.prepTime ?? null,
      allergens: c.allergensUnknown ? null : c.allergens!.trim(),
      allergensUnknown: c.allergensUnknown,
      storageMethod: c.storageMethod.trim(),
      packagingCondition: c.packagingCondition.trim(),
      isPreviouslyServed: false,
      confirmedBy: user.id,
      confirmedAt: now,
    });
    await audit(tx, user.id, "batch_published", "food_batch", id);
    const eligible = await candidatesFor({
      requiredTransport: input.requiredTransport,
      estimatedQuantity: input.estimatedQuantity,
      locationAddress: input.address,
      latitude: input.latitude,
      longitude: input.longitude,
    });
    await notify(tx, eligible.map((e) => e.userId), id, "new_batch", "دفعة جديدة متاحة", `«${input.title.trim()}» متاحة للحجز.`);
    await notify(tx, await adminIds(tx), id, "new_batch", "تبرع جديد بانتظار التنسيق", `نُشرت «${input.title.trim()}».`);
    return id;
  });
}

interface ClaimRow {
  id: number;
  status: string;
  charityId: number;
  reservedAt: string;
  expiresAt: string;
}

/**
 * One role-scoped view of a batch. Unrelated users get 404; contact details are
 * only returned to the owner, admins and the charity holding the reservation.
 */
export async function batchDetail(id: number, user: AuthUser, claimId?: number) {
  const [batch] = await listBatches(sql`b.id = ${id}`);
  const missing = () => new HttpError(404, "الدفعة غير موجودة.");
  if (!batch) throw missing();
  const [extra] = await rows<{
    donorId: number; description: string | null; coordinatorPhone: string;
    safetyHoldReason: string | null; cancelReason: string | null;
  }>(sql`
    SELECT donor_id::int AS "donorId", description, coordinator_phone AS "coordinatorPhone",
      safety_hold_reason AS "safetyHoldReason", cancel_reason AS "cancelReason"
    FROM food_batches WHERE id = ${id}`);
  const claims = await rows<ClaimRow>(sql`
    SELECT c.id::int, c.status, c.acceptance_source AS source, c.reserved_at AS "reservedAt",
      c.expires_at AS "expiresAt", c.release_reason AS "releaseReason", c.charity_id::int AS "charityId",
      o.name AS "charityName", o.official_phone AS "charityPhone", p.contact_person AS "charityContact",
      v.transport_type AS "vehicleType", v.capacity AS "vehicleCapacity"
    FROM claims c
    JOIN organizations o ON o.id = c.charity_id
    JOIN charity_profiles p ON p.user_id = o.user_id
    JOIN vehicles v ON v.id = c.vehicle_id
    WHERE c.batch_id = ${id} ORDER BY c.id DESC`);

  const now = new Date();
  const isCharity = user.role === "charity";
  const mine = isCharity ? claims.filter((c) => c.charityId === user.organizationId) : claims;
  let claim = claimId
    ? mine.find((c) => c.id === claimId)
    : mine.find((c) => c.status === "reserved" || c.status === "collected");
  if (claimId && !claim) throw missing();

  let eligible: Awaited<ReturnType<typeof listVehiclesOf>> = [];
  let blocked: string | null = null;
  let distance: number | null = null;
  if (isCharity) {
    const [charity] = await listActiveCharities(user.organizationId!);
    if (!charity) throw missing();
    distance = distanceKm(charity.latitude, charity.longitude, batch.latitude, batch.longitude);
    const open = batch.status === "available" && !batch.isSafetyHold && batch.pickupWindowEnd > now;
    if (open && servesAddress(charity.serviceAreas, batch.locationAddress)) {
      eligible = eligibleVehicles(await listVehiclesOf(charity.id), batch);
    }
    // Visible to a charity only when it can take it or already dealt with it.
    if (!mine.length && !eligible.length) throw missing();
    if (!eligible.length) blocked = "هذه الدفعة غير متاحة لكم للحجز الآن.";
    else if (batch.pickupWindowStart > now) blocked = "لم يبدأ وقت الاستلام بعد.";
  } else if (user.role === "donor" && extra!.donorId !== user.organizationId) {
    throw missing();
  }

  const [receipt] = claim?.status === 'collected' && user.role !== 'donor' ? await rows(sql`
    select h.variance_reason as "varianceReason", h.notes, h.handover_time::text as "collectedAt",
    exists(select 1 from handover_photos where handover_id=h.id and photo_type='pickup') as "hasPickup",
    exists(select 1 from handover_photos where handover_id=h.id and photo_type='delivery') as "hasDelivery"
    from handovers h where h.claim_id=${claim.id}`) : [];
  const contactAllowed = !isCharity || claim?.status === "reserved";
  const [checklist] = await rows<{ prepTime: string | null; confirmedAt: string }>(sql`
    SELECT packaging_condition AS "packagingCondition", storage_method AS "storageMethod",
      prep_time AS "prepTime", allergens, allergens_unknown AS "allergensUnknown", confirmed_at AS "confirmedAt"
    FROM food_safety_checklists WHERE batch_id = ${id}`);
  const events = await rows<{ createdAt: string }>(sql`
    SELECT a.id::int, a.action, a.entity_type AS "entityType", a.entity_id::int AS "entityId",
      u.full_name AS "actorName", a.created_at AS "createdAt"
    FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
    WHERE a.entity_type = 'food_batch' AND a.entity_id = ${id}
    ORDER BY a.created_at, a.id`);
  const date = (value: string) => new Date(value);

  return {
    // A charity never learns who else holds or collected the batch.
    batch: {
      ...batch,
      distanceKm: distance,
      ...(isCharity && claim?.status !== "reserved" && claim?.status !== "collected" && { charityName: null, receivedMeals: null }),
    },
    description: extra!.description,
    latitude: batch.latitude,
    longitude: batch.longitude,
    mapUrl: `https://www.google.com/maps/search/?api=1&query=${batch.latitude},${batch.longitude}`,
    coordinatorPhone: contactAllowed ? extra!.coordinatorPhone : null,
    safetyHoldReason: extra!.safetyHoldReason,
    cancelReason: extra!.cancelReason,
    checklist: {
      ...checklist!,
      prepTime: checklist!.prepTime ? date(checklist!.prepTime) : null,
      confirmedAt: date(checklist!.confirmedAt),
    },
    claim: claim ? { ...claim, ...(receipt??{}), reservedAt: date(claim.reservedAt), expiresAt: date(claim.expiresAt) } : null,
    // Charities get state changes only, without names or other parties.
    events: (isCharity ? events.filter((e) => (e as unknown as { action: string }).action === "batch_published") : events)
      .map((e) => ({ ...e, createdAt: date(e.createdAt), ...(isCharity && { actorName: null }) })),
    eligibleVehicles: eligible,
    canCancel: !isCharity && ["available", "reserved", "fallback"].includes(batch.status),
    canReserve: eligible.length > 0 && blocked === null,
    reserveBlockedReason: claim?.status === "reserved" ? null : blocked,
    serverTime: now,
  };
}
