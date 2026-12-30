import { chartRows, type ChartEntry } from "../src/lib/appleChart";
import { errorResponse, privateJson, sharedJson } from "./respond";

export async function handlePodcasts(request: Request) {
  const params = new URL(request.url).searchParams;
  const country = params.get("country")?.toUpperCase() ?? "US";
  const id = params.get("id");
  const term = params.get("q")?.trim();
  if (
    !/^[A-Z]{2}$/.test(country) ||
    (id !== null && !/^[1-9]\d{0,15}$/.test(id)) ||
    (term?.length ?? 0) > 200
  )
    return privateJson({ error: "Invalid podcast search." }, 400);
  const url = id
    ? "https://itunes.apple.com/lookup?" +
      new URLSearchParams({ id, entity: "podcastEpisode", limit: "200", country })
    : term
      ? "https://itunes.apple.com/search?" +
        new URLSearchParams({ term, media: "podcast", entity: "podcast", country, limit: "50" })
      : `https://itunes.apple.com/${country.toLowerCase()}/rss/toppodcasts/limit=50/json`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!response.ok)
      return privateJson(
        { error: "Podcast directory unavailable." },
        response.status === 429 ? 429 : 502,
      );
    const data = await response.json<{ feed?: { entry: ChartEntry[] }; results?: unknown[] }>();
    const rows = data.feed ? chartRows(data.feed.entry) : data.results;
    if (!Array.isArray(rows)) throw new Error("Missing results");
    return term && !id ? privateJson(rows) : sharedJson(rows, 900);
  } catch (error) {
    return errorResponse(error, "Podcast directory");
  }
}
