import { NextRequest } from "next/server";
import { corsJson, corsOptions } from "@/lib/api-cors";
import { computeDriveTimes, type DriveDestination } from "@/lib/drive-time";
import { getRegionProvider } from "@/lib/providers";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsOptions();
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      lat?: number;
      lng?: number;
      region?: string;
      hospitalIds?: string[];
    };
    if (typeof body.lat !== "number" || typeof body.lng !== "number") {
      return corsJson({ error: "lat and lng are required" }, { status: 400 });
    }

    const provider = getRegionProvider(body.region || "qc");
    const wanted = body.hospitalIds?.length ? new Set(body.hospitalIds) : null;
    const destinations: DriveDestination[] = provider.hospitals
      .filter((h) => h.lat != null && h.lng != null && (!wanted || wanted.has(h.id)))
      .map((h) => ({ id: h.id, lat: h.lat as number, lng: h.lng as number }));

    const result = await computeDriveTimes(body.lat, body.lng, destinations);
    return corsJson(result, {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return corsJson({ error: "Failed to compute drive times", details: message }, { status: 502 });
  }
}

export async function GET(request: NextRequest) {
  const lat = Number(request.nextUrl.searchParams.get("lat"));
  const lng = Number(request.nextUrl.searchParams.get("lng"));
  const region = request.nextUrl.searchParams.get("region") || "qc";
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return corsJson({ error: "lat and lng are required" }, { status: 400 });
  }
  const provider = getRegionProvider(region);
  const destinations: DriveDestination[] = provider.hospitals
    .filter((h) => h.lat != null && h.lng != null)
    .map((h) => ({ id: h.id, lat: h.lat as number, lng: h.lng as number }));
  const result = await computeDriveTimes(lat, lng, destinations);
  return corsJson(result, {
    headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
  });
}
