import { calculateDistanceKm } from "./geo";

export interface DriveDestination {
  id: string;
  lat: number;
  lng: number;
}

export interface DriveTimesResult {
  source: "osrm" | "haversine";
  minutes: Record<string, number>;
}

const cache = new Map<string, { expiresAt: number; result: DriveTimesResult }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

function cacheKey(lat: number, lng: number, ids: string[]): string {
  return `${lat.toFixed(3)},${lng.toFixed(3)}:${ids.slice().sort().join(",")}`;
}

export function estimateDriveMinutes(distanceKm: number): number {
  // Urban/suburban Québec average used only when OSRM is unavailable.
  const kmh = distanceKm < 15 ? 35 : distanceKm < 60 ? 55 : 80;
  return Math.max(1, Math.round((distanceKm / kmh) * 60));
}

function haversineTimes(
  originLat: number,
  originLng: number,
  destinations: DriveDestination[]
): DriveTimesResult {
  const minutes: Record<string, number> = {};
  for (const dest of destinations) {
    const km = calculateDistanceKm(originLat, originLng, dest.lat, dest.lng);
    minutes[dest.id] = estimateDriveMinutes(km);
  }
  return { source: "haversine", minutes };
}

export async function computeDriveTimes(
  originLat: number,
  originLng: number,
  destinations: DriveDestination[]
): Promise<DriveTimesResult> {
  const usable = destinations.filter((d) => Number.isFinite(d.lat) && Number.isFinite(d.lng));
  const key = cacheKey(
    originLat,
    originLng,
    usable.map((d) => d.id)
  );
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.result;

  const fallback = haversineTimes(originLat, originLng, usable);
  if (usable.length === 0) return fallback;

  try {
    const minutes: Record<string, number> = { ...fallback.minutes };
    const batchSize = 40;
    let usedOsrm = false;
    for (let i = 0; i < usable.length; i += batchSize) {
      const batch = usable.slice(i, i + batchSize);
      const coords = [`${originLng},${originLat}`, ...batch.map((d) => `${d.lng},${d.lat}`)].join(";");
      const url = `https://router.project-osrm.org/table/v1/driving/${coords}?sources=0&annotations=duration`;
      const res = await fetch(url, {
        headers: { "User-Agent": "UrgencesQuebecApp/1.0 (+https://urgences-hopitaux.vercel.app)" },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
      const data = (await res.json()) as { durations?: Array<Array<number | null>> };
      const row = data.durations?.[0];
      if (!row || row.length < batch.length + 1) throw new Error("OSRM payload incomplete");
      usedOsrm = true;
      batch.forEach((dest, index) => {
        const seconds = row[index + 1];
        if (seconds != null && !Number.isNaN(seconds)) {
          minutes[dest.id] = Math.max(1, Math.round(seconds / 60));
        }
      });
    }
    const result: DriveTimesResult = { source: usedOsrm ? "osrm" : "haversine", minutes };
    cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, result });
    return result;
  } catch {
    cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, result: fallback });
    return fallback;
  }
}
