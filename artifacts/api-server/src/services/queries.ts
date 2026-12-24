import { sql, type SQL } from "drizzle-orm";
import { db } from "@workspace/db";
import { APP_TIMEZONE } from "../lib/env";

export async function rows<T>(query: SQL): Promise<T[]> {
  const result = await db.execute(query);
  return result.rows as T[];
}

/**
 * KPI-03 source: one row per collected batch that has pickup evidence. The
 * EXISTS check keeps several photos from multiplying the count.
 */
export const verifiedPickups = sql`(
  SELECT c.batch_id, c.charity_id, b.donor_id, h.received_meal_count AS meals, h.handover_time
  FROM claims c
  JOIN handovers h ON h.claim_id = c.id
  JOIN food_batches b ON b.id = c.batch_id
  WHERE c.status = 'collected' AND b.status = 'collected'
    AND EXISTS (SELECT 1 FROM handover_photos p WHERE p.handover_id = h.id AND p.photo_type = 'pickup')
) AS v`;

/** Verified meals per day for the last seven local days. */
export function weeklyMeals(filter: SQL = sql`true`) {
  return rows<{ date: string; meals: number }>(sql`
    SELECT to_char(d, 'YYYY-MM-DD') AS date, COALESCE(SUM(v.meals), 0)::int AS meals
    FROM generate_series((now() AT TIME ZONE ${APP_TIMEZONE})::date - 6,
                         (now() AT TIME ZONE ${APP_TIMEZONE})::date, interval '1 day') AS d
    LEFT JOIN ${verifiedPickups}
      ON (v.handover_time AT TIME ZONE ${APP_TIMEZONE})::date = d::date AND ${filter}
    GROUP BY d ORDER BY d`);
}

export interface BatchRow {
  id: number;
  title: string;
  donorName: string;
  foodType: string;
  estimatedQuantity: number;
  pickupWindowStart: Date;
  pickupWindowEnd: Date;
  requiredTransport: string;
  status: string;
  isSafetyHold: boolean;
  locationAddress: string;
  imageUrl: string | null;
  publishedAt: Date;
  receivedMeals: number | null;
  charityName: string | null;
  latitude: number;
  longitude: number;
  distanceKm: number | null;
}

export async function listBatches(where: SQL = sql`true`, limit = 50): Promise<BatchRow[]> {
  const result = await rows<BatchRow>(sql`
    SELECT b.id::int, b.title, o.name AS "donorName", b.food_type AS "foodType",
      b.estimated_quantity AS "estimatedQuantity",
      b.pickup_window_start AS "pickupWindowStart", b.pickup_window_end AS "pickupWindowEnd",
      b.required_transport AS "requiredTransport", b.status, b.is_safety_hold AS "isSafetyHold",
      b.location_address AS "locationAddress", b.image_url AS "imageUrl", b.published_at AS "publishedAt",
      v.meals AS "receivedMeals", co.name AS "charityName",
      b.latitude::float8 AS latitude, b.longitude::float8 AS longitude, NULL::float8 AS "distanceKm"
    FROM food_batches b
    JOIN organizations o ON o.id = b.donor_id
    LEFT JOIN claims c ON c.batch_id = b.id AND c.status IN ('reserved', 'collected')
    LEFT JOIN organizations co ON co.id = c.charity_id
    LEFT JOIN ${verifiedPickups} ON v.batch_id = b.id
    WHERE ${where}
    ORDER BY b.published_at DESC, b.id DESC
    LIMIT ${limit}`);
  return result.map((b) => ({
    ...b,
    // Uploaded images are served through an authorized route.
    imageUrl: b.imageUrl?.startsWith("uploads/") ? `api/batches/${b.id}/image` : b.imageUrl,
    pickupWindowStart: new Date(b.pickupWindowStart),
    pickupWindowEnd: new Date(b.pickupWindowEnd),
    publishedAt: new Date(b.publishedAt),
  }));
}
