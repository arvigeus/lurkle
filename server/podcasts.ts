import { errorResponse, privateJson, sharedJson } from "./respond";

interface ChartEntry {
  id: { attributes: { "im:id": string }; label: string };
  "im:name": { label: string };
  "im:artist"?: { label: string };
  "im:image"?: { label: string }[];
}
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
    const rows =
      data.feed?.entry?.map((entry) => ({
        id: entry.id.attributes["im:id"],
        url: entry.id.label,
        name: entry["im:name"].label,
        artistName: entry["im:artist"]?.label,
        artworkUrl100: entry["im:image"]?.at(-1)?.label,
      })) ?? data.results;
    if (!Array.isArray(rows)) throw new Error("Missing results");
    return term && !id ? privateJson(rows) : sharedJson(rows, 900);
  } catch (error) {
    return errorResponse(error, "Podcast directory");
  }
}
