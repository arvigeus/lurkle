// MyAnimeList's official API, for people with a client ID. MyAnimeList rejects
// browser requests that carry the ID, so they pass through /api/mal.
import { getJson, postJson } from "../lib/http";
import type { Title } from "../media";
import type { Filters, Page, TitleDetails } from "./types";

export interface MalAnime {
  id: number;
  title: string;
  main_picture?: { medium?: string; large?: string };
  alternative_titles?: { en?: string };
  start_date?: string;
  synopsis?: string;
  mean?: number;
  nsfw?: string;
  media_type?: string;
  genres?: { name: string }[];
  num_episodes?: number;
  average_episode_duration?: number;
  studios?: { name: string }[];
  start_season?: { season?: string; year?: number };
  source?: string;
  rating?: string;
  background?: string;
}

/** Parameters /api/mal accepts besides the client ID. */
export type MalLookup =
  | { id: number }
  | { search: string; offset: number }
  | { ranking: string; offset: number };

export function mal<T>(client: string, lookup: MalLookup, signal: AbortSignal) {
  return postJson<T>("/api/mal", { client, ...lookup }, { signal, secret: true });
}

function title(x: MalAnime, space: "movies" | "series"): Title {
  return {
    kind: "title",
    space,
    ref: { source: "anime", id: x.id },
    malId: x.id,
    name: x.alternative_titles?.en || x.title,
    year: x.start_date?.slice(0, 4),
    art: x.main_picture?.large || x.main_picture?.medium,
    overview: x.synopsis,
    genres: x.genres?.map((g) => g.name),
    episodeCount: x.num_episodes,
    link: "https://myanimelist.net/anime/" + x.id,
  };
}

/** MyAnimeList pages hold 100 entries. */
const MAL_PAGE = 100;

/**
 * Whether MyAnimeList can answer this selection. It has no filters, and ranks
 * only by popularity, or by score for films and series separately.
 */
export function malCanBrowse(space: "movies" | "series", query: string, f: Filters): boolean {
  if (f.genre || f.season || f.status || f.rating || f.minYear || f.maxYear) return false;
  if (query) return !f.sort && query.length >= 2;
  return space === "movies"
    ? f.sort === "rating"
    : !f.sort || f.sort === "popular" || f.sort === "rating";
}

export async function browseMal(
  space: "movies" | "series",
  query: string,
  page: number,
  f: Filters,
  client: string,
  signal: AbortSignal,
): Promise<Page<Title>> {
  const offset = (page - 1) * MAL_PAGE;
  const lookup: MalLookup = query
    ? { search: query, offset }
    : {
        ranking: f.sort === "rating" ? (space === "movies" ? "movie" : "tv") : "bypopularity",
        offset,
      };
  const data = await mal<{ data: { node: MalAnime }[]; paging?: { next?: string } }>(
    client,
    lookup,
    signal,
  );
  const type = space === "movies" ? "movie" : "tv";
  return {
    items: data.data
      .map((row) => row.node)
      .filter((x) => x.media_type === type && x.nsfw !== "black")
      .map((x) => title(x, space)),
    next: data.paging?.next ? page + 1 : undefined,
  };
}

/** Details beyond AniList's, for people with a client ID. */
export async function malDetails(
  malId: number,
  client: string,
  signal: AbortSignal,
): Promise<TitleDetails> {
  const x = await mal<MalAnime>(client, { id: malId }, signal);
  const words = (value: string | undefined) => value?.replaceAll("_", " ");
  return {
    malScore: x.mean,
    overview: x.synopsis || undefined,
    background: x.background || undefined,
    premiere:
      [words(x.start_season?.season), x.start_season?.year].filter(Boolean).join(" ") || undefined,
    sourceMaterial: words(x.source),
    ageRating: x.rating?.replaceAll("_", "-").toUpperCase(),
    episodeCount: x.num_episodes || undefined,
    runtime: x.average_episode_duration ? Math.round(x.average_episode_duration / 60) : undefined,
    studios: x.studios?.map((s) => s.name),
  };
}

/** Public score from Jikan, a mirror of MyAnimeList that needs no key. */
export async function jikanScore(malId: number, signal: AbortSignal): Promise<number | undefined> {
  const { data } = await getJson<{ data?: { mal_id: number; score?: number | null } }>(
    "https://api.jikan.moe/v4/anime/" + malId,
    { signal },
  );
  const score = data?.mal_id === malId ? data.score : undefined;
  return score && score > 0 && score <= 10 ? score : undefined;
}
