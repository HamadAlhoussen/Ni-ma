import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

/**
 * Closes reservations and batches whose server deadline has passed. Runs before
 * operational reads (no in-memory timers).
 */
export async function expireStale(): Promise<void> {
  await db.transaction(async (tx) => {
    // Expired locks: reopen the batch only while time remains and no hold applies.
    await tx.execute(sql`
      WITH expired AS (
        UPDATE claims SET status = 'expired', released_at = now(), updated_at = now()
        WHERE status = 'reserved' AND expires_at <= now()
        RETURNING id, batch_id
      ), batches AS (
        UPDATE food_batches b SET updated_at = now(),
          status = CASE WHEN b.pickup_window_end > now() THEN 'available'::batch_status
                        ELSE 'expired'::batch_status END
        FROM expired e WHERE b.id = e.batch_id AND b.status = 'reserved'
      )
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, created_at)
      SELECT NULL, 'claim_expired', 'claim', id, now() FROM expired`);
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
