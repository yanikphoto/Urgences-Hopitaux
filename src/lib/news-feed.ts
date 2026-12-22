export type NewsKind = "urgent" | "disruption" | "strike" | "info";
export type NewsFeedKind = "news" | "closures";

export interface NewsItem {
  id: string;
  kind: NewsKind;
  source: string;
  publishedAt: string;
  title: string;
  summary: string;
  url: string | null;
  region: string | null;
}

const SANTE_RSS = "https://ici.radio-canada.ca/info/rss/info/sante/en-continu";
const QUEBEC_RSS = "https://ici.radio-canada.ca/info/rss/regions/quebec/en-continu";

const FALLBACK_NEWS: NewsItem[] = [
  {
    id: "fallback-gap",
    kind: "info",
    source: "Santé Québec",
    publishedAt: new Date().toISOString(),
    title: "Avant d'aller à l'urgence, pensez au 811 ou au GAP",
    summary:
      "Pour un problème qui n'est pas une urgence vitale, Info-Santé 811 et le Guichet d'accès à la première ligne peuvent vous orienter.",
    url: "https://www.quebec.ca/sante/trouver-une-ressource/info-sante-811",
    region: null,
  },
];

function decodeXml(value: string): string {
  const named: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
  };
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&([a-zA-Z]+);/g, (match, name: string) => named[name] ?? match)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function classify(title: string, summary: string): NewsKind {
  const text = `${title} ${summary}`.toLowerCase();
  if (/(ferm|closed|fermeture|réorient|reorient)/.test(text)) return "urgent";
  if (/(grève|greve|strike|débray|debray)/.test(text)) return "strike";
  if (/(achaland|urgence|disruption|perturb|délai|delai)/.test(text)) return "disruption";
  return "info";
}

function parseRss(xml: string, source: string): NewsItem[] {
  const items: NewsItem[] = [];
  const blocks = xml.split(/<item[\s>]/i).slice(1);
  for (const block of blocks) {
    const title = decodeXml((block.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
    const summary = decodeXml(
      (block.match(/<description[^>]*>([\s\S]*?)<\/description>/i) || [])[1] || ""
    );
    const url = decodeXml((block.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || "") || null;
    const publishedAt =
      decodeXml((block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1] || "") ||
      new Date().toISOString();
    if (!title) continue;
    items.push({
      id: url || `${source}-${title}`,
      kind: classify(title, summary),
      source,
      publishedAt,
      title,
      summary: summary.slice(0, 280),
      url,
      region: null,
    });
  }
  return items;
}

async function fetchRss(url: string, source: string): Promise<NewsItem[]> {
  const res = await fetch(url, {
    headers: { "User-Agent": "UrgencesQuebecApp/1.0 (+https://urgences-hopitaux.vercel.app)" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`RSS HTTP ${res.status}`);
  return parseRss(await res.text(), source);
}

export async function loadNewsFeed(kind: NewsFeedKind): Promise<{
  items: NewsItem[];
  fallback: boolean;
  sourceNotice: string;
}> {
  try {
    const [sante, quebec] = await Promise.allSettled([
      fetchRss(SANTE_RSS, "Radio-Canada Santé"),
      fetchRss(QUEBEC_RSS, "Radio-Canada Québec"),
    ]);
    const merged: NewsItem[] = [];
    if (sante.status === "fulfilled") merged.push(...sante.value);
    if (quebec.status === "fulfilled") merged.push(...quebec.value);
    if (merged.length === 0) throw new Error("empty feeds");

    const seen = new Set<string>();
    const unique = merged.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });

    const filtered =
      kind === "closures"
        ? unique.filter((item) => item.kind !== "info" || /urgence|hôpital|hopital|CISSS|CIUSSS|Santé Québec/i.test(`${item.title} ${item.summary}`))
        : unique.filter((item) =>
            /urgence|hôpital|hopital|santé|sante|CISSS|CIUSSS|médecin|medecin/i.test(
              `${item.title} ${item.summary}`
            )
          );

    return {
      items: (filtered.length ? filtered : unique).slice(0, 30),
      fallback: false,
      sourceNotice: "Sources : Radio-Canada Santé / Québec, avec repli local si le flux est indisponible.",
    };
  } catch {
    return {
      items: FALLBACK_NEWS,
      fallback: true,
      sourceNotice: "Flux d'actualités temporairement indisponible. Voici un message de repli.",
    };
  }
}
