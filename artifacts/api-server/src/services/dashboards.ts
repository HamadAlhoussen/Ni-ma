import { sql } from "drizzle-orm";
import { APP_TIMEZONE } from "../lib/env";
import { listBatches, rows, verifiedPickups, weeklyMeals } from "./queries";

export async function donorDashboard(orgId: number) {
  const [totals] = await rows<{ activeCount: number; collectedCount: number; verifiedMeals: number }>(sql`
    SELECT
      (SELECT COUNT(*)::int FROM food_batches WHERE donor_id = ${orgId}
        AND status IN ('available', 'reserved', 'fallback')) AS "activeCount",
      COUNT(*)::int AS "collectedCount", COALESCE(SUM(v.meals), 0)::int AS "verifiedMeals"
    FROM ${verifiedPickups} WHERE v.donor_id = ${orgId}`);
  return {
    ...totals!,
    weeklyMeals: await weeklyMeals(sql`v.donor_id = ${orgId}`),
    batches: await listBatches(sql`b.donor_id = ${orgId}`),
  };
}

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(a)) * 10) / 10;
}

export async function charityDashboard(orgId: number) {
  const [org] = await rows<{ latitude: number; longitude: number }>(sql`
    SELECT latitude::float8, longitude::float8 FROM organizations WHERE id = ${orgId}`);
  // FR-09: open, unheld, in time, with a free vehicle of the exact type and enough capacity.
  const eligible = await listBatches(sql`
    b.status = 'available' AND NOT b.is_safety_hold AND b.pickup_window_end > now()
    AND EXISTS (SELECT 1 FROM vehicles ve WHERE ve.organization_id = ${orgId}
      AND ve.is_active AND ve.is_available AND ve.transport_type = b.required_transport
      AND ve.capacity >= b.estimated_quantity
      AND NOT EXISTS (SELECT 1 FROM claims x WHERE x.vehicle_id = ve.id AND x.status = 'reserved'))`);
  const vehicles = await rows(sql`
    SELECT ve.id::int, ve.transport_type AS "transportType", ve.capacity, ve.is_active AS "isActive",
      ve.is_available AS "isAvailable",
      EXISTS (SELECT 1 FROM claims x WHERE x.vehicle_id = ve.id AND x.status = 'reserved') AS "isBusy"
    FROM vehicles ve WHERE ve.organization_id = ${orgId} ORDER BY ve.id`);
  const claims = await rows<{ reservedAt: string; expiresAt: string }>(sql`
    SELECT c.id::int, c.batch_id::int AS "batchId", b.title AS "batchTitle", o.name AS "donorName",
      c.status, c.reserved_at AS "reservedAt", c.expires_at AS "expiresAt", v.meals AS "receivedMeals"
    FROM claims c
    JOIN food_batches b ON b.id = c.batch_id
    JOIN organizations o ON o.id = b.donor_id
    LEFT JOIN ${verifiedPickups} ON v.batch_id = c.batch_id AND c.status = 'collected'
    WHERE c.charity_id = ${orgId}
    ORDER BY c.reserved_at DESC LIMIT 30`);
  const [totals] = await rows<{ collectedCount: number; collectedMeals: number }>(sql`
    SELECT COUNT(*)::int AS "collectedCount", COALESCE(SUM(v.meals), 0)::int AS "collectedMeals"
    FROM ${verifiedPickups} WHERE v.charity_id = ${orgId}`);
  return {
    ...totals!,
    eligibleBatches: eligible
      .map((b) => ({ ...b, distanceKm: distanceKm(org!.latitude, org!.longitude, b.latitude, b.longitude) }))
      .sort((a, b) => a.distanceKm - b.distanceKm),
    vehicles,
    claims: claims.map((c) => ({ ...c, reservedAt: new Date(c.reservedAt), expiresAt: new Date(c.expiresAt) })),
    weeklyMeals: await weeklyMeals(sql`v.charity_id = ${orgId}`),
  };
}

export async function adminDashboard() {
  // SRS section 9. NULLIF keeps a zero denominator as "no data".
  const [kpis] = await rows(sql`
    SELECT
      (100.0 * (SELECT COUNT(*) FROM ${verifiedPickups}) /
        NULLIF((SELECT COUNT(*) FROM food_batches WHERE status IN ('collected', 'expired')), 0))::float8 AS "rescueRate",
      (SELECT (AVG(EXTRACT(EPOCH FROM (f.first_at - b.published_at))) / 60)::float8
        FROM (SELECT batch_id, MIN(reserved_at) AS first_at FROM claims GROUP BY batch_id) f
        JOIN food_batches b ON b.id = f.batch_id) AS "avgResponseMinutes",
      (SELECT COALESCE(SUM(v.meals), 0)::int FROM ${verifiedPickups}) AS "verifiedMeals",
      (SELECT (100.0 * COUNT(*) FILTER (WHERE status = 'collected') / NULLIF(COUNT(*), 0))::float8
        FROM claims WHERE status <> 'reserved') AS "completionRate",
      (SELECT COUNT(*)::int FROM food_batches WHERE status = 'cancelled') AS "cancelledBatches"`);
  const statusCounts = await rows(sql`SELECT status, COUNT(*)::int AS count FROM food_batches GROUP BY status ORDER BY status`);
  const [counts] = await rows<{ donorCount: number; charityCount: number; pendingVerification: number; safetyHolds: number }>(sql`
    SELECT COUNT(*) FILTER (WHERE org_type = 'donor')::int AS "donorCount",
      COUNT(*) FILTER (WHERE org_type = 'charity')::int AS "charityCount",
      COUNT(*) FILTER (WHERE NOT is_verified)::int AS "pendingVerification",
      (SELECT COUNT(*)::int FROM food_batches WHERE is_safety_hold AND status NOT IN ('collected', 'cancelled')) AS "safetyHolds"
    FROM organizations`);
  const activity = await rows<{ createdAt: string }>(sql`
    SELECT a.id::int, a.action, a.entity_type AS "entityType", a.entity_id::int AS "entityId",
      u.full_name AS "actorName", a.created_at AS "createdAt"
    FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
    ORDER BY a.created_at DESC, a.id DESC LIMIT 10`);

  const current = sql`a.status = 'active' AND s.status = 'active'
    AND (now() AT TIME ZONE ${APP_TIMEZONE})::date BETWEEN a.start_date AND a.end_date`;
  const [sponsorship] = await rows<{ activeSponsors: number; fundedMeals: number }>(sql`
    SELECT (SELECT COUNT(DISTINCT s.id)::int FROM sponsors s
        JOIN sponsorship_agreements a ON a.sponsor_id = s.id WHERE ${current}) AS "activeSponsors",
      (SELECT COALESCE(SUM(funded_meals), 0)::int FROM batch_funding) AS "fundedMeals"`);
  // Money stays in exact numeric and is never combined across currencies.
  const totals = await rows(sql`
    SELECT a.currency, SUM(a.budget)::numeric(16,2)::text AS budget,
      SUM(f.accrued)::numeric(16,2)::text AS accrued,
      (SUM(a.budget) - SUM(f.accrued))::numeric(16,2)::text AS remaining
    FROM sponsorship_agreements a
    JOIN sponsors s ON s.id = a.sponsor_id
    CROSS JOIN LATERAL (SELECT COALESCE(SUM(amount), 0) AS accrued FROM batch_funding WHERE agreement_id = a.id) f
    WHERE ${current}
    GROUP BY a.currency ORDER BY a.currency`);

  return {
    kpis: kpis!,
    statusCounts,
    weeklyMeals: await weeklyMeals(),
    ...counts!,
    queue: await listBatches(sql`b.status IN ('available', 'reserved', 'fallback')
      OR (b.is_safety_hold AND b.status NOT IN ('collected', 'cancelled'))`),
    activity: activity.map((a) => ({ ...a, createdAt: new Date(a.createdAt) })),
    sponsorship: { ...sponsorship!, totals },
  };
}
