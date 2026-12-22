import fs from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";

const QUEBEC_URL =
  "https://www.quebec.ca/sante/systeme-et-services-de-sante/organisation-des-services/donnees-systeme-sante-quebecois-services/situation-urgences";

const TOTAL_PAGES = 12;

const VERIFIED_FALLBACKS = {
  "833": {
    lat: 45.4723792,
    lng: -73.6020273,
    erPhone: "+1-514-934-1934",
    erPhoneDisplay: "514 934-1934",
    erPhoneExtension: "31610",
    mainPhone: "+1-514-934-1934",
    mainPhoneDisplay: "514 934-1934",
    phoneSource: "er",
  },
  "831": {
    lat: 45.4723792,
    lng: -73.6020273,
    erPhone: "+1-514-934-1934",
    erPhoneDisplay: "514 934-1934",
    erPhoneExtension: "25626",
    mainPhone: "+1-514-412-4400",
    mainPhoneDisplay: "514 412-4400",
    phoneSource: "er",
  },
  "668": {
    lat: 46.2307675,
    lng: -72.6268859,
    erPhone: "+1-819-293-2071",
    erPhoneDisplay: "819 293-2071",
    erPhoneExtension: null,
    mainPhone: "+1-819-293-2071",
    mainPhoneDisplay: "819 293-2071",
    phoneSource: "main",
  },
  "638": {
    lat: 46.5254357,
    lng: -72.7411383,
    erPhone: "+1-819-536-7500",
    erPhoneDisplay: "819 536-7500",
    erPhoneExtension: "2606",
    mainPhone: "+1-819-536-7500",
    mainPhoneDisplay: "819 536-7500",
    phoneSource: "er",
  },
};

function cleanText(str) {
  return (str || "")
    .replace(/\u00a0|\u202f/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchHtml(url) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "UrgencesQuebecApp/1.0 (+https://vercel.app)",
      "Accept-Language": "fr-CA,fr;q=0.9,en;q=0.8",
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return await res.text();
}

async function fetchAllHospitalBasics() {
  const pageNumbers = Array.from({ length: TOTAL_PAGES }, (_, i) => i + 1);
  const pages = await Promise.all(
    pageNumbers.map((page) =>
      fetchHtml(`${QUEBEC_URL}?id=24981&tx_solr%5Bpage%5D=${page}`)
    )
  );

  const hospitals = [];
  const seen = new Set();

  for (const html of pages) {
    const $ = cheerio.load(html);
    $("#situation-urgences-c1 .hospital_element").each((_, el) => {
      const card = $(el);
      const name = cleanText(card.find("li.title .font-weight-bold").first().text());
      const addrEl = card.find("li.title .adresse").first();
      const addrHtml = addrEl.html() || "";
      const addrParts = addrHtml
        .split(/<br\s*\/?>/i)
        .map((part) => cleanText(cheerio.load(part).text()))
        .filter(Boolean);

      const address = addrParts[0] || "";
      const region = addrParts[1] || "";
      const ficheHref = card.find(".lien-fiche-sante a").attr("href") || "";
      const noficheMatch = ficheHref.match(/nofiche=(\d+)/i);
      const nofiche = noficheMatch ? noficheMatch[1] : "";

      if (name && !seen.has(nofiche || name)) {
        seen.add(nofiche || name);
        hospitals.push({
          id: nofiche || name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          nofiche,
          name,
          address,
          region,
          ficheUrl: ficheHref,
        });
      }
    });
  }

  return hospitals;
}

function extractPhoneFromSection($, container) {
  const links = container.find('a[href^="tel:"]');
  if (!links.length) return null;

  const firstLink = links.first();
  const href = firstLink.attr("href") || "";
  const tel = href.replace(/^tel:/i, "").trim();
  const display = cleanText(firstLink.text());
  const parentText = cleanText(firstLink.parent().text());
  const extMatch = parentText.match(/poste\s*[:#]?\s*(\d+)/i);
  const extension = extMatch ? extMatch[1] : null;

  return {
    phone: tel || display,
    phoneDisplay: display || tel,
    phoneExtension: extension,
  };
}

async function enrichHospital(hospital) {
  if (!hospital.ficheUrl) {
    return {
      ...hospital,
      lat: null,
      lng: null,
      erPhone: null,
      erPhoneDisplay: null,
      erPhoneExtension: null,
      mainPhone: null,
      mainPhoneDisplay: null,
      phoneSource: "none",
      lastVerifiedAt: new Date().toISOString(),
    };
  }

  try {
    const html = await fetchHtml(hospital.ficheUrl);
    const $ = cheerio.load(html);

    // Coordinates from Google Maps link: /@45.4640993,-73.5639898/
    let lat = null;
    let lng = null;
    const mapsHref = $('a.lien-itineraire, a[href*="google.ca/maps"], a[href*="google.com/maps"]')
      .first()
      .attr("href") || "";
    const coordMatch = mapsHref.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (coordMatch) {
      lat = parseFloat(coordMatch[1]);
      lng = parseFloat(coordMatch[2]);
    }

    // ER specific phone inside #collapse-urgence
    const erSection = $("#collapse-urgence");
    const erInfo = erSection.length ? extractPhoneFromSection($, erSection) : null;

    // Fallback: look for any accordion item whose heading mentions "urgence"
    let altErInfo = null;
    if (!erInfo) {
      $(".accordeon__item, .card").each((_, item) => {
        if (altErInfo) return;
        const text = cleanText($(item).find(".accordeon__item-bouton, .card-header").text()).toLowerCase();
        if (text.includes("urgence")) {
          altErInfo = extractPhoneFromSection($, $(item));
        }
      });
    }

    // General / Principal phone from top Coordonnees section (outside accordions)
    const mainInfo = extractPhoneFromSection($, $("main, #contenu, body").first());

    const chosenEr = erInfo || altErInfo;
    const fallback = VERIFIED_FALLBACKS[hospital.nofiche];
    const finalLat = lat ?? fallback?.lat ?? null;
    const finalLng = lng ?? fallback?.lng ?? null;
    const finalErPhone = chosenEr?.phone || mainInfo?.phone || fallback?.erPhone || null;
    const finalErDisplay =
      chosenEr?.phoneDisplay || mainInfo?.phoneDisplay || fallback?.erPhoneDisplay || null;
    const finalErExt =
      chosenEr?.phoneExtension || (chosenEr ? null : fallback?.erPhoneExtension ?? null);
    const finalMainPhone = mainInfo?.phone || fallback?.mainPhone || null;
    const finalMainDisplay = mainInfo?.phoneDisplay || fallback?.mainPhoneDisplay || null;
    const phoneSource = chosenEr
      ? "er"
      : mainInfo
      ? "main"
      : fallback?.phoneSource || "none";

    return {
      ...hospital,
      lat: finalLat,
      lng: finalLng,
      erPhone: finalErPhone,
      erPhoneDisplay: finalErDisplay,
      erPhoneExtension: finalErExt,
      mainPhone: finalMainPhone,
      mainPhoneDisplay: finalMainDisplay,
      phoneSource,
      lastVerifiedAt: new Date().toISOString(),
    };
  } catch (err) {
    console.error(`Failed ${hospital.name} (${hospital.nofiche}):`, err.message);
    return {
      ...hospital,
      lat: null,
      lng: null,
      erPhone: null,
      erPhoneDisplay: null,
      erPhoneExtension: null,
      mainPhone: null,
      mainPhoneDisplay: null,
      phoneSource: "error",
      lastVerifiedAt: new Date().toISOString(),
    };
  }
}

async function loadExistingSpecialties() {
  try {
    const raw = await fs.readFile(path.join(process.cwd(), "src", "data", "hospitals.json"), "utf8");
    const parsed = JSON.parse(raw);
    const map = new Map();
    for (const hospital of parsed.hospitals || []) {
      map.set(hospital.id, Array.isArray(hospital.specialties) ? hospital.specialties : []);
    }
    return map;
  } catch {
    return new Map();
  }
}

async function run() {
  console.log("Fetching all Quebec ER listings from quebec.ca...");
  const specialtyMap = await loadExistingSpecialties();
  const basics = await fetchAllHospitalBasics();
  console.log(`Found ${basics.length} hospitals. Enriching coordinates & ER phone numbers...`);

  const batchSize = 10;
  const enriched = [];
  for (let i = 0; i < basics.length; i += batchSize) {
    const batch = basics.slice(i, i + batchSize);
    const results = await Promise.all(batch.map(enrichHospital));
    enriched.push(
      ...results.map((hospital) => ({
        ...hospital,
        specialties: specialtyMap.get(hospital.id) || hospital.specialties || [],
      }))
    );
    console.log(`Processed ${Math.min(i + batchSize, basics.length)} / ${basics.length}`);
  }

  const missingCoords = enriched.filter((h) => h.lat == null || h.lng == null);
  const missingPhones = enriched.filter((h) => !h.erPhone);
  console.log(`Done. Missing coords: ${missingCoords.length}, Missing phones: ${missingPhones.length}`);
  if (missingCoords.length > 0) {
    console.log("Missing coords:", missingCoords.map((h) => `${h.name} (${h.nofiche})`));
  }
  if (missingPhones.length > 0) {
    console.log("Missing phones:", missingPhones.map((h) => `${h.name} (${h.nofiche})`));
  }

  const outPath = path.join(process.cwd(), "src", "data", "hospitals.json");
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(
    outPath,
    JSON.stringify(
      {
        syncedAt: new Date().toISOString(),
        verifyIntervalDays: 180,
        count: enriched.length,
        hospitals: enriched,
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(`Saved to ${outPath}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
