import { db, claims, foodBatches, organizations } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import type { RequestHandler } from "express";
import {
  ConfirmPickupBody,
  ConfirmPickupParams,
  ConfirmPickupResponse,
} from "@workspace/api-zod";
import { parse } from "../validators/parse";
import { HttpError } from "../lib/http-error";
import { APP_TIMEZONE } from "../lib/env";
import { audit } from "./audit";
import { adminIds, notify } from "./notify";
import { lockBatch, dbNow, type Tx } from "./reservations";
import { fileOf, store, withFiles } from "./media";

// Lock in priority order. A separate statement after the locks sees charges committed while waiting.
async function fund(tx: Tx, batch: number, count: number, at: Date) {
  await tx.execute(
    sql`select id from sponsors where status='active' order by id for share`,
  );
  const candidates =
    await tx.execute(sql`select a.id from sponsorship_agreements a join sponsors s on s.id=a.sponsor_id
 where a.status='active' and s.status='active' and (${at}::timestamptz at time zone ${APP_TIMEZONE})::date between a.start_date and a.end_date
 order by a.start_date,a.id for update of a for key share of s`);
  for (const { id } of candidates.rows) {
    const result = await tx.execute(sql`with available as (
 select a.*,least(${count}::numeric,div(a.budget-coalesce((select sum(amount) from batch_funding where agreement_id=a.id),0),a.fee_per_meal))::int as qty
 from sponsorship_agreements a where id=${id})
 insert into batch_funding(batch_id,agreement_id,funded_meals,fee_per_meal_snapshot,amount,currency,created_at)
 select ${batch},id,qty,fee_per_meal,qty*fee_per_meal,currency,${at} from available where qty>0 returning amount,currency`);
    const charge = result.rows[0];
    if (charge) {
      await audit(
        tx,
        null,
        "funding_accrued",
        "food_batch",
        batch,
        `${charge.amount} ${charge.currency}`,
      );
      return;
    }
  }
}
export const collect: RequestHandler = async (req, res) => {
  const { id } = parse(ConfirmPickupParams, req.params);
  const user = req.user!;
  const result = await withFiles((created) =>
    db.transaction(async (tx) => {
      const [ref] = await tx.select().from(claims).where(eq(claims.id, id));
      if (!ref || ref.charityId !== user.organizationId)
        throw new HttpError(404, "الحجز غير موجود.");
      const batch = await lockBatch(tx, ref.batchId);
      const [claim] = await tx
        .select()
        .from(claims)
        .where(eq(claims.id, id))
        .for("update");
      if (claim?.status === "collected")
        return (
          await tx.execute(
            sql`select id::int,received_meal_count as meals,exists(select 1 from handover_photos where handover_id=h.id and photo_type='delivery') as delivery from handovers h where claim_id=${id}`,
          )
        ).rows[0];
      const check = (now: Date) => {
        if (
          claim?.status !== "reserved" ||
          batch.status !== "reserved" ||
          batch.isSafetyHold ||
          now < claim.reservedAt ||
          now >= claim.expiresAt ||
          now < batch.pickupWindowStart ||
          now >= batch.pickupWindowEnd
        )
          throw new HttpError(409, "انتهت المهلة أو لم يعد الحجز نشطاً.");
      };
      check(await dbNow(tx));
      const body = parse(
        ConfirmPickupBody.omit({ pickup: true, delivery: true }),
        req.body,
      );
      const count = Number(body.count),
        reason = body.reason?.trim(),
        notes = body.notes?.trim();
      if (!/^\d+$/.test(body.count) || count < 1 || count > 2147483647)
        throw new HttpError(400, "أدخل عدداً صحيحاً موجباً للوجبات.");
      if (count !== batch.estimatedQuantity && !reason)
        throw new HttpError(400, "اذكر سبب اختلاف عدد الوجبات.");
      const pickup = fileOf(req, "pickup"),
        delivery = fileOf(req, "delivery");
      if (!pickup) throw new HttpError(400, "صورة الاستلام مطلوبة.");
      const photos = [["pickup", await store(pickup, "evidence", created)]];
      if (delivery)
        photos.push(["delivery", await store(delivery, "evidence", created)]);
      const now = await dbNow(tx);
      check(now);
      const handover = (
        await tx.execute(
          sql`insert into handovers(claim_id,received_meal_count,variance_reason,notes,handover_time,confirmed_by,created_at,updated_at) values(${id},${count},${reason || null},${notes || null},${now},${user.id},${now},${now}) returning id::int`,
        )
      ).rows[0]!;
      for (const [kind, name] of photos)
        await tx.execute(
          sql`insert into handover_photos(handover_id,photo_type,photo_url) values(${handover.id},${kind},${name})`,
        );
      // The partial vehicle reservation index covers only reserved claims.
      await tx
        .update(claims)
        .set({ status: "collected", collectedAt: now, updatedAt: now })
        .where(eq(claims.id, id));
      await tx
        .update(foodBatches)
        .set({ status: "collected", updatedAt: now })
        .where(eq(foodBatches.id, batch.id));
      await audit(
        tx,
        user.id,
        "pickup_confirmed",
        "food_batch",
        batch.id,
        `claim ${id}: ${count}`,
      );
      await fund(tx, batch.id, count, now);
      const [donor] = await tx
        .select()
        .from(organizations)
        .where(eq(organizations.id, batch.donorId));
      await notify(
        tx,
        [donor!.userId, user.id, ...(await adminIds(tx))],
        batch.id,
        "batch_update",
        "تم توثيق الاستلام",
        `استُلمت ${count} وجبة من «${batch.title}».`,
      );
      return { id: handover.id, meals: count, delivery: !!delivery };
    }),
  );
  res.json(ConfirmPickupResponse.parse(result));
};
