import { NextRequest } from "next/server";
import { corsJson, corsOptions } from "@/lib/api-cors";
import { getRegionProvider } from "@/lib/providers";
import { appendSnapshots, readSnapshots } from "@/lib/snapshots-store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsOptions();
}

export async function GET(request: NextRequest) {
  const region = request.nextUrl.searchParams.get("region") || "qc";
  try {
    const provider = getRegionProvider(region);
    const payload = await provider.fetchLiveStatus();
    try {
      const store = await readSnapshots();
      const ageMs = store.updatedAt ? Date.now() - Date.parse(store.updatedAt) : Infinity;
      if (ageMs >= 50 * 60 * 1000) {
        await appendSnapshots(payload.hospitals.map((h) => ({ id: h.id, waitMinutes: h.waitMinutes })));
      }
    } catch {
      // History logging must never block live wait times
    }
    return corsJson(payload, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return corsJson(
      { error: "Failed to fetch live ER status", details: message },
      { status: 502 }
    );
  }
}
