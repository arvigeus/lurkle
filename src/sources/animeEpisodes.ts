// Episode titles of an anime: animap maps a MyAnimeList ID to Kitsu, whose
// episode list it serves.
import { getJson } from "../lib/http";
import { plainText } from "../lib/text";
import { secure } from "../lib/url";
import type { Episode } from "./types";

const API = "https://animap.id/api/";

interface KitsuEpisode {
  number?: number;
  title_en_us?: string | null;
  title_en_jp?: string | null;
  canonical_title?: string | null;
  description?: string | null;
  airdate?: string | null;
  thumbnail?: string | null;
}

/**
 * The single Kitsu anime of a MyAnimeList ID. Mappings that name several Kitsu
 * entries, or that don't confirm the MyAnimeList ID, are too unsure to use.
 */
export function kitsuIdOf(sources: readonly string[], malId: number): string | undefined {
  const ids = new Set(
    sources.flatMap((url) => /^https:\/\/kitsu\.(?:app|io)\/anime\/(\d+)\/?$/.exec(url)?.[1] ?? []),
  );
  const confirmed = sources.some(
    (url) => url.split("/").slice(0, 5).join("/") === "https://myanimelist.net/anime/" + malId,
  );
  return ids.size === 1 && confirmed ? [...ids][0] : undefined;
}

/** Kitsu's episodes over numbered ones; numbered ones alone when Kitsu has none. */
export function mergeEpisodes(listed: readonly KitsuEpisode[], count: number): Episode[] {
  // A number listed twice is ambiguous and stays plain.
  const byNumber = new Map<number, Episode | null>();
  for (const x of listed) {
    if (!x.number || !Number.isSafeInteger(x.number) || x.number < 1) continue;
    byNumber.set(
      x.number,
      byNumber.has(x.number)
        ? null
        : {
            number: x.number,
            name: x.title_en_us || x.title_en_jp || x.canonical_title || undefined,
            art: secure(x.thumbnail ?? undefined),
            date: x.airdate ?? undefined,
            overview: plainText(x.description),
          },
    );
  }
  if (!count)
    return [...byNumber.values()].filter((x) => x !== null).sort((a, b) => a.number - b.number);
  return Array.from({ length: count }, (_, i) => byNumber.get(i + 1) ?? { number: i + 1 });
}

export async function animeEpisodes(
  malId: number,
  count: number | undefined,
  signal: AbortSignal,
): Promise<Episode[]> {
  const total = Math.min(2000, count ?? 0);
  try {
    const { sources = [] } = await getJson<{ sources?: string[] }>(API + "v1/map/mal/" + malId, {
      signal,
    });
    const kitsu = kitsuIdOf(sources, malId);
    if (!kitsu) return mergeEpisodes([], total);
    const { episodes = [] } = await getJson<{ episodes?: KitsuEpisode[] }>(
      API + "kitsu/" + kitsu + "/episodes",
      {
        signal,
      },
    );
    return mergeEpisodes(episodes, total);
  } catch (error) {
    // Titles are a nicety: without them the episodes are still listed by number.
    if (signal.aborted) throw error;
    return mergeEpisodes([], total);
  }
}
