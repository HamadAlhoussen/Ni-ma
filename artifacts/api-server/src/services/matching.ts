// Pure matching rules (NFR-08). Exact transport type, full-batch capacity.

export interface MatchVehicle {
  id: number;
  transportType: string;
  capacity: number;
  isActive: boolean;
  isAvailable: boolean;
  isBusy: boolean;
}

export interface MatchBatch {
  requiredTransport: string;
  estimatedQuantity: number;
  locationAddress: string;
}

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(a)) * 10) / 10;
}

const normalize = (s: string) =>
  s.replace(/[\u064B-\u065F]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").trim();

/**
 * Batches carry no area column, so a service area is compatible when one of the
 * charity's listed areas appears in the pickup address.
 */
export function servesAddress(serviceAreas: string, address: string): boolean {
  const target = normalize(address);
  return serviceAreas
    .split(/[،,;/\n]+/)
    .flatMap((part) => [part, ...part.split(/\s+و(?=\S{3})/)])
    .map(normalize)
    .some((area) => area.length >= 3 && target.includes(area));
}

export function eligibleVehicles<T extends MatchVehicle>(vehicles: T[], batch: MatchBatch): T[] {
  return vehicles.filter(
    (v) =>
      v.isActive &&
      v.isAvailable &&
      !v.isBusy &&
      v.transportType === batch.requiredTransport &&
      v.capacity >= batch.estimatedQuantity,
  );
}
