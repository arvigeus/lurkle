import { chartRows, type ChartEntry } from "../lib/appleChart";
import { getJson, ServiceError } from "../lib/http";
import { secure } from "../lib/url";
import type { Episode, Podcast } from "../media";

interface Row {
  id?: string;
  trackId?: number;
  collectionId?: number;
  trackName?: string;
  name?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  artworkUrl160?: string;
  artworkUrl60?: string;
  url?: string;
  collectionViewUrl?: string;
  trackViewUrl?: string;
  episodeUrl?: string;
  episodeContentType?: string;
  releaseDate?: string;
  trackTimeMillis?: number;
  kind?: string;
}

export async function podcasts(country: string, q: string, id: string, signal: AbortSignal) {
  const params = new URLSearchParams({ country });
  if (id) params.set("id", id);
  else if (q.trim()) params.set("q", q.trim());
  const rows: Row[] = await getJson<Row[]>("/api/podcasts?" + params, { signal }).catch(
    async (error: unknown) => {
      // Apple's public RSS feed permits browser requests even when the edge lookup fails.
      if (
        id ||
        q.trim() ||
        !(error instanceof ServiceError) ||
        error.status !== 502 ||
        !/^[a-z]{2}$/i.test(country)
      )
        throw error;
      const data = await getJson<{ feed: { entry?: ChartEntry[] } }>(
        `https://itunes.apple.com/${country.toLowerCase()}/rss/toppodcasts/limit=50/json`,
        { signal },
      );
      return chartRows(data.feed.entry);
    },
  );
  const shows: Podcast[] = [];
  const episodes: Episode[] = [];
  for (const row of rows) {
    const name = row.trackName ?? row.name;
    if (!name) continue;
    const art = secure(row.artworkUrl160 ?? row.artworkUrl100 ?? row.artworkUrl60);
    if (row.kind === "podcast-episode") {
      const url = secure(row.episodeUrl);
      if (row.episodeContentType !== "audio" || !url || !row.trackId) continue;
      episodes.push({
        kind: "episode",
        space: "music",
        id: String(row.trackId),
        name,
        art,
        url,
        artist: row.collectionName,
        album: row.releaseDate?.slice(0, 10),
        durationMs: row.trackTimeMillis,
      });
    } else {
      const key = String(row.id ?? row.collectionId);
      if (!/^[1-9]\d{0,15}$/.test(key)) continue;
      shows.push({
        kind: "podcast",
        space: "music",
        id: key,
        name,
        artist: row.artistName,
        art,
        link: secure(row.url ?? row.trackViewUrl ?? row.collectionViewUrl),
      });
    }
  }
  return { shows, episodes };
}
