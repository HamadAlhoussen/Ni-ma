import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

/**
 * Closes reservations and batches whose server deadline has passed. Runs before
 * operational reads and writes (no in-memory timers).
 */
export async function expireStale(): Promise<void> {
  await db.transaction(async (tx) => {
    // Lock batches first: every writer locks batch, then claim.
    await tx.execute(sql`
      SELECT id FROM food_batches
      WHERE id IN (SELECT batch_id FROM claims WHERE status = 'reserved' AND expires_at <= now())
      ORDER BY id FOR UPDATE`);
    // Reopen a batch only while time remains; a safety hold keeps blocking it.
    await tx.execute(sql`
      WITH expired AS (
        UPDATE claims SET status = 'expired', released_at = now(), updated_at = now()
        WHERE status = 'reserved' AND expires_at <= now()
        RETURNING id, batch_id, charity_id
      ), batches AS (
        UPDATE food_batches b SET updated_at = now(),
          status = CASE WHEN b.pickup_window_end > now() THEN 'available'::batch_status
                        ELSE 'expired'::batch_status END
        FROM expired e WHERE b.id = e.batch_id AND b.status = 'reserved'
      ), alerts AS (
        INSERT INTO notifications (user_id, batch_id, type, title, message, created_at)
        SELECT DISTINCT r.user_id, e.batch_id, 'expired'::notification_type, 'انتهت مهلة الحجز',
          'انتهت مهلة حجز «' || b.title || '». لا يجوز استخدام التكليف السابق.', now()
        FROM expired e
        JOIN food_batches b ON b.id = e.batch_id
        CROSS JOIN LATERAL (
          SELECT user_id FROM organizations WHERE id IN (e.charity_id, b.donor_id)
          UNION SELECT id FROM users WHERE role = 'admin'
        ) r
      )
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, created_at)
      SELECT NULL, 'claim_expired', 'food_batch', batch_id, now() FROM expired`);
    await tx.execute(sql`
      WITH closed AS (
        UPDATE food_batches SET status = 'expired', updated_at = now()
        WHERE status IN ('available', 'fallback') AND pickup_window_end <= now()
        RETURNING id
      )
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, created_at)
      SELECT NULL, 'batch_expired', 'food_batch', id, now() FROM closed`);
  });
}
