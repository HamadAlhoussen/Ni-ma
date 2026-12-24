import { sql } from "drizzle-orm";
import { distanceKm, eligibleVehicles, servesAddress, type MatchBatch, type MatchVehicle } from "./matching";
import { rows } from "./queries";

export interface Charity {
  id: number;
  userId: number;
  name: string;
  officialPhone: string;
  contactPerson: string;
  serviceAreas: string;
  latitude: number;
  longitude: number;
}

export async function listVehiclesOf(orgId?: number) {
  return rows<MatchVehicle & { organizationId: number }>(sql`
    SELECT ve.id::int, ve.organization_id::int AS "organizationId", ve.transport_type AS "transportType",
      ve.capacity, ve.is_active AS "isActive", ve.is_available AS "isAvailable",
      EXISTS (SELECT 1 FROM claims x WHERE x.vehicle_id = ve.id AND x.status = 'reserved') AS "isBusy"
    FROM vehicles ve WHERE ${orgId === undefined ? sql`true` : sql`ve.organization_id = ${orgId}`}
    ORDER BY ve.id`);
}

/** Verified, active charities only. */
export async function listActiveCharities(orgId?: number) {
  return rows<Charity>(sql`
    SELECT o.id::int, u.id::int AS "userId", o.name, o.official_phone AS "officialPhone",
      p.contact_person AS "contactPerson", p.service_areas AS "serviceAreas",
      o.latitude::float8, o.longitude::float8
    FROM organizations o
    JOIN users u ON u.id = o.user_id
    JOIN charity_profiles p ON p.user_id = u.id
    WHERE o.org_type = 'charity' AND u.role = 'charity' AND u.status = 'active' AND o.is_verified
      AND ${orgId === undefined ? sql`true` : sql`o.id = ${orgId}`}
    ORDER BY o.id`);
}

/** Charities that could take the batch now, nearest first, then organization id. */
export async function candidatesFor(batch: MatchBatch & { latitude: number; longitude: number }) {
  const [charities, vehicles] = await Promise.all([listActiveCharities(), listVehiclesOf()]);
  return charities
    .filter((c) => servesAddress(c.serviceAreas, batch.locationAddress))
    .map((c) => ({
      ...c,
      distanceKm: distanceKm(c.latitude, c.longitude, batch.latitude, batch.longitude),
      vehicles: eligibleVehicles(vehicles.filter((v) => v.organizationId === c.id), batch),
    }))
    .filter((c) => c.vehicles.length > 0)
    .sort((a, b) => a.distanceKm - b.distanceKm || a.id - b.id);
}
