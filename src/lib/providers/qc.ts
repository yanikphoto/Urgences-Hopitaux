import hospitalsDb from "@/data/hospitals.json";
import { mergeHospitalData, scrapeQuebecErLive } from "@/lib/er-scraper";
import type { ErStatusResponse, PermanentHospital } from "@/lib/types";
import type { RegionProvider } from "./types";

const CACHE_TTL_MS = 5 * 60 * 1000;
const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;

let cachedResponse: ErStatusResponse | null = null;
let cachedAtMs = 0;

export function getQuebecHospitals(): PermanentHospital[] {
  return hospitalsDb.hospitals as PermanentHospital[];
}

export async function fetchQuebecLiveStatus(): Promise<ErStatusResponse> {
  const now = Date.now();
  if (cachedResponse && now - cachedAtMs < CACHE_TTL_MS) {
    return cachedResponse;
  }

  try {
    const { cards, sourceNotice } = await scrapeQuebecErLive();
    const permanent = getQuebecHospitals();
    const merged = mergeHospitalData(permanent, cards);
    const syncedAtMs = Date.parse(hospitalsDb.syncedAt || "");
    const phoneVerificationDue =
      Number.isNaN(syncedAtMs) || now - syncedAtMs >= SIX_MONTHS_MS;

    const payload: ErStatusResponse = {
      region: "qc",
      updatedAt: new Date().toISOString(),
      sourceNotice,
      totalCount: merged.length,
      phoneVerificationDue,
      hospitals: merged,
    };

    cachedResponse = payload;
    cachedAtMs = now;
    return payload;
  } catch (err) {
    if (cachedResponse) return cachedResponse;
    throw err;
  }
}

export const quebecProvider: RegionProvider = {
  id: "qc",
  country: "CA",
  label: { fr: "Québec", en: "Quebec" },
  get hospitals() {
    return getQuebecHospitals();
  },
  fetchLiveStatus: fetchQuebecLiveStatus,
};
