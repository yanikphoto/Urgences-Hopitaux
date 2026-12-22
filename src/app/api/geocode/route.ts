import { NextRequest } from "next/server";
import { corsJson, corsOptions } from "@/lib/api-cors";

const geocodeCache = new Map<
  string,
  { lat: number; lng: number; label: string; expiresAt: number }
>();

const FULL_POSTAL_RE = /^([A-Z]\d[A-Z])\s*(\d[A-Z]\d)$/i;
const FSA_RE = /^[GHJ]\d[A-Z]$/i;

function isInsideQuebec(lat: number, lng: number): boolean {
  return (
    !Number.isNaN(lat) &&
    !Number.isNaN(lng) &&
    lat >= 44.8 &&
    lat <= 62.7 &&
    lng >= -80.0 &&
    lng <= -57.0
  );
}

async function geocodePostalWithGeocoderCa(
  compactPostal: string,
  formattedLabel: string
): Promise<{ lat: number; lng: number; label: string } | null> {
  try {
    const res = await fetch(
      `https://geocoder.ca/?locate=${encodeURIComponent(compactPostal)}&json=1`,
      {
        headers: { "User-Agent": "UrgencesQuebecApp/1.0 (+https://vercel.app)" },
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      latt?: string;
      longt?: string;
      error?: unknown;
      standard?: { city?: string; prov?: string };
    };
    if (data.error || !data.latt || !data.longt) {
      await new Promise((resolve) => setTimeout(resolve, 350));
      const retry = await fetch(
        `https://geocoder.ca/?locate=${encodeURIComponent(compactPostal)}&json=1`,
        {
          headers: { "User-Agent": "UrgencesQuebecApp/1.0 (+https://vercel.app)" },
          cache: "no-store",
        }
      );
      if (!retry.ok) return null;
      const retryData = (await retry.json()) as typeof data;
      if (retryData.error || !retryData.latt || !retryData.longt) return null;
      const retryLat = parseFloat(retryData.latt);
      const retryLng = parseFloat(retryData.longt);
      if (!isInsideQuebec(retryLat, retryLng)) return null;
      const retryCity = retryData.standard?.city?.trim();
      return {
        lat: retryLat,
        lng: retryLng,
        label: retryCity ? `${formattedLabel} (${retryCity})` : formattedLabel,
      };
    }
    const lat = parseFloat(data.latt);
    const lng = parseFloat(data.longt);
    if (!isInsideQuebec(lat, lng)) return null;

    const city = data.standard?.city?.trim();
    const label = city ? `${formattedLabel} (${city})` : formattedLabel;
    return { lat, lng, label };
  } catch {
    return null;
  }
}

async function geocodeWithNominatim(
  query: string
): Promise<{ lat: number; lng: number; label: string } | null> {
  try {
    const searchUrl = new URL("https://nominatim.openstreetmap.org/search");
    searchUrl.searchParams.set("format", "json");
    searchUrl.searchParams.set("countrycodes", "ca");
    searchUrl.searchParams.set("viewbox", "-79.8,62.6,-57.1,44.9");
    searchUrl.searchParams.set("bounded", "1");
    searchUrl.searchParams.set("limit", "1");
    searchUrl.searchParams.set("q", `${query}, Quebec, Canada`);

    const res = await fetch(searchUrl.toString(), {
      headers: {
        "User-Agent": "UrgencesQuebecApp/1.0 (+https://vercel.app)",
        "Accept-Language": "fr-CA,fr;q=0.9,en;q=0.8",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const results = (await res.json()) as Array<{
      lat: string;
      lon: string;
      display_name: string;
    }>;
    if (!results.length) return null;

    const lat = parseFloat(results[0].lat);
    const lng = parseFloat(results[0].lon);
    if (!isInsideQuebec(lat, lng)) return null;

    const label = results[0].display_name.split(",")[0]?.trim() || query;
    return { lat, lng, label };
  } catch {
    return null;
  }
}

async function geocodeWithNrcan(
  query: string
): Promise<{ lat: number; lng: number; label: string } | null> {
  try {
    const res = await fetch(
      `https://www.geolocator.api.geo.ca/geolocation/en/locate?q=${encodeURIComponent(query)}`,
      {
        headers: { "User-Agent": "UrgencesQuebecApp/1.0 (+https://vercel.app)" },
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const items = (await res.json()) as Array<{
      title?: string;
      type?: string;
      geometry?: { coordinates?: [number, number] };
    }>;
    const qcMatch = items.find((item) => {
      const coords = item.geometry?.coordinates;
      if (!coords || !isInsideQuebec(coords[1], coords[0])) return false;
      const title = (item.title || "").toLowerCase();
      const type = (item.type || "").toLowerCase();
      return title.includes("quebec") || type.includes("postalcode") || /^[ghj]\d[a-z]/i.test(item.title || "");
    });
    if (!qcMatch?.geometry?.coordinates) return null;
    const [lng, lat] = qcMatch.geometry.coordinates;
    const label = qcMatch.title?.split(",")[0]?.trim() || query;
    return { lat, lng, label };
  } catch {
    return null;
  }
}

export function OPTIONS() {
  return corsOptions();
}

export async function GET(request: NextRequest) {
  const rawQuery = (request.nextUrl.searchParams.get("q") || "").trim();
  if (!rawQuery || rawQuery.length < 2) {
    return corsJson({ error: "Query too short" }, { status: 400 });
  }

  const postalMatch = rawQuery.match(FULL_POSTAL_RE);
  const fsaMatch = rawQuery.match(FSA_RE);

  const normalizedKey = postalMatch
    ? `${postalMatch[1].toUpperCase()}${postalMatch[2].toUpperCase()}`
    : rawQuery.toLowerCase();

  const cached = geocodeCache.get(normalizedKey);
  if (cached && cached.expiresAt > Date.now()) {
    return corsJson({
      lat: cached.lat,
      lng: cached.lng,
      label: cached.label,
    });
  }

  let resolved: { lat: number; lng: number; label: string } | null = null;

  if (postalMatch) {
    const compact = `${postalMatch[1].toUpperCase()}${postalMatch[2].toUpperCase()}`;
    const formatted = `${postalMatch[1].toUpperCase()} ${postalMatch[2].toUpperCase()}`;
    resolved =
      (await geocodePostalWithGeocoderCa(compact, formatted)) ||
      (await geocodeWithNominatim(formatted)) ||
      (await geocodeWithNrcan(formatted)) ||
      (await geocodeWithNrcan(compact.slice(0, 3)));
    if (resolved && resolved.label === compact.slice(0, 3)) {
      resolved = { ...resolved, label: formatted };
    }
  } else if (fsaMatch) {
    const fsa = rawQuery.toUpperCase();
    resolved =
      (await geocodePostalWithGeocoderCa(`${fsa}1A1`, fsa)) ||
      (await geocodeWithNominatim(fsa));
  } else {
    resolved =
      (await geocodeWithNominatim(rawQuery)) ||
      (await geocodeWithNrcan(rawQuery));
  }

  if (!resolved) {
    return corsJson({ error: "Not found" }, { status: 404 });
  }

  geocodeCache.set(normalizedKey, {
    ...resolved,
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  });

  return corsJson(resolved);
}
