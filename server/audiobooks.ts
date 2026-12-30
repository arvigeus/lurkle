import { upstreamFetch } from "./upstream";
import { chartRows, type ChartEntry } from "../src/lib/appleChart";
import { errorResponse, privateJson, sharedJson } from "./respond";

interface StoreRow {
  kind?: string;
  wrapperType?: string;
  collectionId?: number;
  trackId?: number;
  collectionName?: string;
  trackName?: string;
  artistName?: string;
  collectionViewUrl?: string;
  trackViewUrl?: string;
  releaseDate?: string;
  artworkUrl100?: string;
  description?: string;
}

/** Search the regional Apple audiobook catalog, or reopen one of its records. */
export async function handleAudiobooks(request: Request) {
  if (request.method !== "GET") return privateJson({ error: "Use GET." }, 405);
  const params = new URL(request.url).searchParams;
  const country = (params.get("country") ?? "US").toUpperCase();
  const chart = params.get("chart") === "1";
  const id = params.get("id");
  const q = params.get("q")?.trim() ?? "";
  const by = params.get("by");
  if (
    !/^[A-Z]{2}$/.test(country) ||
    (id !== null && !/^[1-9]\d{0,15}$/.test(id)) ||
    (chart ? id !== null || params.has("q") || by !== null : !id && (!q || q.length > 180)) ||
    (by !== null && by !== "title" && by !== "author")
  )
    return privateJson({ error: "Invalid audiobook search." }, 400);
  const query = new URLSearchParams({ country, entity: "audiobook" });
  if (id) query.set("id", id);
  else {
    query.set("term", q);
    query.set("media", "audiobook");
    query.set("limit", "50");
    if (by) query.set("attribute", by === "author" ? "authorTerm" : "titleTerm");
  }
  try {
    const response = await upstreamFetch(
      chart
        ? `https://itunes.apple.com/${country.toLowerCase()}/rss/topaudiobooks/limit=50/json`
        : "https://itunes.apple.com/" + (id ? "lookup?" : "search?") + query,
      { signal: AbortSignal.timeout(12000) },
    );
    if (!response.ok) return privateJson({ error: "Audiobook catalog unavailable." }, 502);
    if (chart) {
      const data = await response.json<{ feed?: { entry?: ChartEntry[] } }>();
      if (!data.feed) throw new Error("Missing chart");
      return sharedJson(
        chartRows(data.feed.entry).map((row) => ({
          id: Number(row.id),
          name: row.name,
          author: row.artistName,
          art: row.artworkUrl100,
          link: row.url,
          date: row.date,
        })),
        900,
      );
    }
    const data = await response.json<{ results?: StoreRow[] }>();
    if (!Array.isArray(data.results)) throw new Error("Missing results");
    const rows = data.results.flatMap((row) => {
      const key = row.collectionId ?? row.trackId;
      const name = row.collectionName ?? row.trackName;
      if ((row.wrapperType ?? row.kind) !== "audiobook" || !key || !name) return [];
      return [
        {
          id: key,
          name,
          author: row.artistName,
          art: row.artworkUrl100,
          link: row.collectionViewUrl ?? row.trackViewUrl,
          date: row.releaseDate,
          description: row.description,
        },
      ];
    });
    return id ? sharedJson(rows, 3600) : privateJson(rows);
  } catch (error) {
    return errorResponse(error, "Audiobook catalog");
  }
}
