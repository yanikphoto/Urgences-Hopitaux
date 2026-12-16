import { NextResponse } from "next/server";
import hospitalsDb from "@/data/hospitals.json";
import { mergeHospitalData, scrapeQuebecErLive } from "@/lib/er-scraper";
import type { ErStatusResponse, PermanentHospital } from "@/lib/types";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;

let cachedResponse: ErStatusResponse | null = null;
let cachedAtMs = 0;

export async function GET() {
  const now = Date.now();
  if (cachedResponse && now - cachedAtMs < CACHE_TTL_MS) {
    return NextResponse.json(cachedResponse, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  }

  try {
    const { cards, sourceNotice } = await scrapeQuebecErLive();
    const permanent = hospitalsDb.hospitals as PermanentHospital[];
    const merged = mergeHospitalData(permanent, cards);

    const syncedAtMs = Date.parse(hospitalsDb.syncedAt || "");
    const phoneVerificationDue =
      Number.isNaN(syncedAtMs) || now - syncedAtMs >= SIX_MONTHS_MS;

    const payload: ErStatusResponse = {
      updatedAt: new Date().toISOString(),
      sourceNotice,
      totalCount: merged.length,
      phoneVerificationDue,
      hospitals: merged,
    };

    cachedResponse = payload;
    cachedAtMs = now;

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (err) {
    if (cachedResponse) {
      return NextResponse.json(cachedResponse, {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        },
      });
    }

    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to fetch live ER status", details: message },
      { status: 502 }
    );
  }
}
