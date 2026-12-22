import { NextRequest } from "next/server";
import { corsJson, corsOptions } from "@/lib/api-cors";
import { getRegionProvider } from "@/lib/providers";
import { appendSnapshots, readSnapshots, summarizeHospitalHistory } from "@/lib/snapshots-store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsOptions();
}

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return true;
  const header = request.headers.get("authorization") || request.headers.get("x-cron-secret");
  return header === `Bearer ${secret}` || header === secret;
}

async function recordIfStale(region: string) {
  const store = await readSnapshots();
  const ageMs = store.updatedAt ? Date.now() - Date.parse(store.updatedAt) : Infinity;
  if (ageMs < 50 * 60 * 1000) return store;
  const live = await getRegionProvider(region).fetchLiveStatus();
  return appendSnapshots(live.hospitals.map((h) => ({ id: h.id, waitMinutes: h.waitMinutes })));
}

export async function GET(request: NextRequest) {
  const hospitalId = request.nextUrl.searchParams.get("hospitalId");
  const region = request.nextUrl.searchParams.get("region") || "qc";
  const record = request.nextUrl.searchParams.get("record") === "1";

  let store = await readSnapshots();
  if (record) {
    if (!authorized(request) && process.env.CRON_SECRET) {
      return corsJson({ error: "Unauthorized" }, { status: 401 });
    }
    try {
      store = await recordIfStale(region);
    } catch {
      // History can still be read if a live scrape fails
    }
  }

  if (!hospitalId) {
    return corsJson({
      updatedAt: store.updatedAt || null,
      hospitalCount: Object.keys(store.hospitals).length,
      status: store.updatedAt ? "ready" : "accumulating",
    });
  }
  const summary = summarizeHospitalHistory(store.hospitals[hospitalId]);
  return corsJson({
    hospitalId,
    updatedAt: store.updatedAt || null,
    ...summary,
    message:
      summary.status === "accumulating"
        ? "History is still accumulating. Check back after a few hourly snapshots."
        : null,
  });
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) {
    return corsJson({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const region = request.nextUrl.searchParams.get("region") || "qc";
    const live = await getRegionProvider(region).fetchLiveStatus();
    const store = await appendSnapshots(
      live.hospitals.map((h) => ({ id: h.id, waitMinutes: h.waitMinutes }))
    );
    return corsJson({
      ok: true,
      updatedAt: store.updatedAt,
      hospitalCount: live.hospitals.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return corsJson({ error: "Failed to record snapshot", details: message }, { status: 502 });
  }
}
