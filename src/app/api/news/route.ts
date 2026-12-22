import { NextRequest } from "next/server";
import { corsJson, corsOptions } from "@/lib/api-cors";
import { loadNewsFeed, type NewsFeedKind } from "@/lib/news-feed";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return corsOptions();
}

export async function GET(request: NextRequest) {
  const kindParam = request.nextUrl.searchParams.get("kind");
  const kind: NewsFeedKind = kindParam === "closures" ? "closures" : "news";
  const payload = await loadNewsFeed(kind);
  return corsJson(payload, {
    headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1200" },
  });
}
