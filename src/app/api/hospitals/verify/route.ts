import { NextRequest } from "next/server";
import { corsJson, corsOptions } from "@/lib/api-cors";
import * as cheerio from "cheerio";
import hospitalsDb from "@/data/hospitals.json";
import type { PermanentHospital } from "@/lib/types";

export const dynamic = "force-dynamic";

const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;

function cleanText(str: string | undefined | null): string {
  return (str || "")
    .replace(/\u00a0|\u202f/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function OPTIONS() {
  return corsOptions();
}

export async function GET(request: NextRequest) {
  const force = request.nextUrl.searchParams.get("force") === "1";
  const syncedAtMs = Date.parse(hospitalsDb.syncedAt || "");
  const elapsedMs = Date.now() - syncedAtMs;

  if (!force && !Number.isNaN(syncedAtMs) && elapsedMs < SIX_MONTHS_MS) {
    return corsJson({
      status: "up_to_date",
      syncedAt: hospitalsDb.syncedAt,
      nextCheckAt: new Date(syncedAtMs + SIX_MONTHS_MS).toISOString(),
      checkedCount: 0,
      changes: [],
    });
  }

  const hospitals = hospitalsDb.hospitals as PermanentHospital[];
  const changes: Array<{
    id: string;
    name: string;
    oldPhone: string | null;
    newPhone: string | null;
  }> = [];

  const batchSize = 15;
  let checkedCount = 0;

  for (let i = 0; i < hospitals.length; i += batchSize) {
    const batch = hospitals.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (h) => {
        if (!h.ficheUrl) return;
        try {
          const res = await fetch(h.ficheUrl, {
            headers: {
              "User-Agent": "UrgencesQuebecApp/1.0 (+https://vercel.app)",
            },
            cache: "no-store",
          });
          if (!res.ok) return;
          const html = await res.text();
          const $ = cheerio.load(html);
          const erLink = $('#collapse-urgence a[href^="tel:"]').first();
          const fallbackLink = $('a[href^="tel:"]').first();
          const chosen = erLink.length ? erLink : fallbackLink;
          const latestPhone = chosen.length
            ? cleanText(chosen.attr("href")?.replace(/^tel:/i, ""))
            : null;
          checkedCount++;
          if (latestPhone && latestPhone !== h.erPhone) {
            changes.push({
              id: h.id,
              name: h.name,
              oldPhone: h.erPhone,
              newPhone: latestPhone,
            });
          }
        } catch {
          // Ignore transient single-facility fetch errors during verification
        }
      })
    );
  }

  return corsJson({
    status: "checked",
    syncedAt: hospitalsDb.syncedAt,
    checkedAt: new Date().toISOString(),
    checkedCount,
    changesCount: changes.length,
    changes,
  });
}
