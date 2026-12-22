import { NextRequest } from "next/server";
import { corsJson, corsOptions } from "@/lib/api-cors";
import { getRegionProvider } from "@/lib/providers";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsOptions();
}

export async function GET(request: NextRequest) {
  const region = request.nextUrl.searchParams.get("region") || "qc";
  try {
    const provider = getRegionProvider(region);
    const payload = await provider.fetchLiveStatus();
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
