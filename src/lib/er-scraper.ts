import * as cheerio from "cheerio";
import type {
  HospitalLiveStatus,
  PermanentHospital,
  WaitCategory,
} from "./types";

const QUEBEC_URL =
  "https://www.quebec.ca/sante/systeme-et-services-de-sante/organisation-des-services/donnees-systeme-sante-quebecois-services/situation-urgences";

const TOTAL_PAGES = 12;

function cleanText(str: string | undefined | null): string {
  return (str || "")
    .replace(/\u00a0|\u202f/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseWaitTimeToMinutes(raw: string): number | null {
  const text = cleanText(raw).toLowerCase();
  if (!text || text.includes("non disponible") || text.includes("indisponible") || text === "-") {
    return null;
  }
  const hmMatch = text.match(/(\d+)\s*h\s*(\d{1,2})?/i);
  if (hmMatch) {
    const hours = parseInt(hmMatch[1], 10);
    const mins = hmMatch[2] ? parseInt(hmMatch[2], 10) : 0;
    if (!Number.isNaN(hours) && !Number.isNaN(mins)) {
      return hours * 60 + mins;
    }
  }
  const minOnly = text.match(/^(\d+)\s*min/i);
  if (minOnly) {
    return parseInt(minOnly[1], 10);
  }
  return null;
}

export function formatWaitMinutes(minutes: number | null): string | null {
  if (minutes == null || Number.isNaN(minutes)) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")} h ${String(m).padStart(2, "0")}`;
}

export function getWaitCategory(waitMinutes: number | null): WaitCategory {
  if (waitMinutes == null) return "gray";
  if (waitMinutes <= 300) return "green"; // 5 hours or less
  if (waitMinutes <= 720) return "yellow"; // > 5 hours to 12 hours
  return "red"; // above 12 hours
}

function parseIntMetric(raw: string): number | null {
  const cleaned = cleanText(raw).replace(/[^\d]/g, "");
  if (!cleaned) return null;
  const n = parseInt(cleaned, 10);
  return Number.isNaN(n) ? null : n;
}

interface ScrapedCard {
  nofiche: string;
  name: string;
  address: string;
  region: string;
  ficheUrl: string;
  waitMinutes: number | null;
  waitDisplay: string | null;
  peopleWaitingDoctor: number | null;
  totalPatientsInEr: number | null;
  stretcherOccupancyPct: number | null;
  avgWaitingRoomStay: string | null;
  avgStretcherStay: string | null;
}

export async function scrapeQuebecErLive(): Promise<{
  cards: ScrapedCard[];
  sourceNotice: string | null;
}> {
  const pageNumbers = Array.from({ length: TOTAL_PAGES }, (_, i) => i + 1);
  const responses = await Promise.all(
    pageNumbers.map(async (page) => {
      const res = await fetch(
        `${QUEBEC_URL}?id=24981&tx_solr%5Bpage%5D=${page}`,
        {
          headers: {
            "User-Agent": "UrgencesQuebecApp/1.0 (+https://vercel.app)",
            "Accept-Language": "fr-CA,fr;q=0.9",
          },
          cache: "no-store",
        }
      );
      if (!res.ok) {
        throw new Error(`Quebec.ca returned HTTP ${res.status} on page ${page}`);
      }
      return res.text();
    })
  );

  const cards: ScrapedCard[] = [];
  const seen = new Set<string>();
  let sourceNotice: string | null = null;

  for (let i = 0; i < responses.length; i++) {
    const $ = cheerio.load(responses[i]);

    if (i === 0) {
      const noticeText = cleanText(
        $('qc-notice[type="warning"], .avis-alerte, #c188000')
          .find("p")
          .filter((_, p) => $(p).text().includes("ne sont pas disponibles"))
          .first()
          .text()
      );
      if (noticeText) {
        sourceNotice = noticeText;
      }
    }

    $("#situation-urgences-c1 .hospital_element").each((_, el) => {
      const card = $(el);
      const name = cleanText(card.find("li.title .font-weight-bold").first().text());
      const addrHtml = card.find("li.title .adresse").first().html() || "";
      const addrParts = addrHtml
        .split(/<br\s*\/?>/i)
        .map((part) => cleanText(cheerio.load(part).text()))
        .filter(Boolean);

      const address = addrParts[0] || "";
      const region = addrParts[1] || "";
      const ficheUrl = card.find(".lien-fiche-sante a").attr("href") || "";
      const noficheMatch = ficheUrl.match(/nofiche=(\d+)/i);
      const nofiche = noficheMatch ? noficheMatch[1] : "";
      const dedupeKey = nofiche || name;

      if (!name || seen.has(dedupeKey)) return;
      seen.add(dedupeKey);

      let waitRaw = "";
      let peopleWaitingDoctor: number | null = null;
      let totalPatientsInEr: number | null = null;
      let stretcherOccupancyPct: number | null = null;
      let avgWaitingRoomStay: string | null = null;
      let avgStretcherStay: string | null = null;

      card.find("li.hopital-item").each((_, item) => {
        const label = cleanText($(item).text()).toLowerCase();
        const value = cleanText($(item).find(".font-weight-bold").first().text());

        if (label.includes("temps d'attente estimé") || label.includes("temps d’attente estimé")) {
          waitRaw = value;
        } else if (label.includes("attendent de voir un médecin")) {
          peopleWaitingDoctor = parseIntMetric(value);
        } else if (label.includes("nombre total de personnes")) {
          totalPatientsInEr = parseIntMetric(value);
        } else if (label.includes("taux d’occupation") || label.includes("taux d'occupation")) {
          stretcherOccupancyPct = parseIntMetric(value);
        } else if (label.includes("dans la salle d’attente") || label.includes("dans la salle d'attente")) {
          avgWaitingRoomStay = formatWaitMinutes(parseWaitTimeToMinutes(value)) || (value || null);
        } else if (label.includes("en attente sur une civière")) {
          avgStretcherStay = formatWaitMinutes(parseWaitTimeToMinutes(value)) || (value || null);
        }
      });

      const waitMinutes = parseWaitTimeToMinutes(waitRaw);
      const waitDisplay = formatWaitMinutes(waitMinutes);

      cards.push({
        nofiche,
        name,
        address,
        region,
        ficheUrl,
        waitMinutes,
        waitDisplay,
        peopleWaitingDoctor,
        totalPatientsInEr,
        stretcherOccupancyPct,
        avgWaitingRoomStay,
        avgStretcherStay,
      });
    });
  }

  return { cards, sourceNotice };
}

export function mergeHospitalData(
  permanent: PermanentHospital[],
  liveCards: ScrapedCard[]
): HospitalLiveStatus[] {
  const byFiche = new Map<string, PermanentHospital>();
  const byName = new Map<string, PermanentHospital>();

  for (const h of permanent) {
    if (h.nofiche) byFiche.set(h.nofiche, h);
    byName.set(h.name.toLowerCase(), h);
  }

  const matchedIds = new Set<string>();
  const merged: HospitalLiveStatus[] = [];

  for (const card of liveCards) {
    const base =
      (card.nofiche && byFiche.get(card.nofiche)) ||
      byName.get(card.name.toLowerCase());

    if (base) {
      matchedIds.add(base.id);
    }

    const waitCategory = getWaitCategory(card.waitMinutes);
    merged.push({
      id: base?.id || card.nofiche || card.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      nofiche: card.nofiche || base?.nofiche || "",
      name: card.name || base?.name || "",
      address: card.address || base?.address || "",
      region: card.region || base?.region || "",
      ficheUrl: card.ficheUrl || base?.ficheUrl || "",
      lat: base?.lat ?? null,
      lng: base?.lng ?? null,
      erPhone: base?.erPhone ?? null,
      erPhoneDisplay: base?.erPhoneDisplay ?? null,
      erPhoneExtension: base?.erPhoneExtension ?? null,
      phoneSource: base?.phoneSource ?? "none",
      lastVerifiedAt: base?.lastVerifiedAt ?? new Date().toISOString(),
      specialties: base?.specialties ?? [],
      waitMinutes: card.waitMinutes,
      waitDisplay: card.waitDisplay,
      waitCategory,
      peopleWaitingDoctor: card.peopleWaitingDoctor,
      totalPatientsInEr: card.totalPatientsInEr,
      stretcherOccupancyPct: card.stretcherOccupancyPct,
      avgWaitingRoomStay: card.avgWaitingRoomStay,
      avgStretcherStay: card.avgStretcherStay,
    });
  }

  // Include any permanent hospital missing from live scrape as unavailable (gray)
  for (const base of permanent) {
    if (!matchedIds.has(base.id)) {
      merged.push({
        id: base.id,
        nofiche: base.nofiche,
        name: base.name,
        address: base.address,
        region: base.region,
        ficheUrl: base.ficheUrl,
        lat: base.lat,
        lng: base.lng,
        erPhone: base.erPhone,
        erPhoneDisplay: base.erPhoneDisplay,
        erPhoneExtension: base.erPhoneExtension,
        phoneSource: base.phoneSource,
        lastVerifiedAt: base.lastVerifiedAt,
        specialties: base.specialties ?? [],
        waitMinutes: null,
        waitDisplay: null,
        waitCategory: "gray",
        peopleWaitingDoctor: null,
        totalPatientsInEr: null,
        stretcherOccupancyPct: null,
        avgWaitingRoomStay: null,
        avgStretcherStay: null,
      });
    }
  }

  return merged;
}
