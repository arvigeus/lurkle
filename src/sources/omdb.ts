// OMDb: searches by people with an OMDb key and no TMDB key, IMDb's scores
// (with Rotten Tomatoes and Metacritic), and episode lists by IMDb ID.
import { episodeRating } from "./types";
import { getJson, ServiceError } from "../lib/http";
import { secure } from "../lib/url";
import type { Title } from "../media";
import { filterTitles } from "./filmFilters";
import type { Episode, Filters, Page } from "./types";

const API = "https://www.omdbapi.com/?";

/** OMDb takes its key only in the address. */
function omdb<T>(params: Record<string, string>, key: string, signal: AbortSignal) {
  return getJson<T & { Response: "True" | "False"; Error?: string }>(
    API + new URLSearchParams({ ...params, apikey: key }),
    { signal, secret: true },
  );
}

export async function searchOmdb(
  space: "movies" | "series",
  query: string,
  page: number,
  filters: Filters,
  key: string,
  signal: AbortSignal,
): Promise<Page<Title>> {
  const data = await omdb<{
    Search?: { Title: string; Year: string; imdbID: string; Poster: string }[];
    totalResults?: string;
  }>({ s: query, type: space === "movies" ? "movie" : "series", page: String(page) }, key, signal);
  if (data.Response === "False" && !/not found/i.test(data.Error ?? ""))
    throw new ServiceError(
      "OMDb couldn’t complete this search: " + (data.Error ?? "unknown error"),
    );
  const rows: Title[] = (data.Search ?? []).map((x) => ({
    kind: "title",
    space,
    ref: { source: "imdb", id: x.imdbID },
    imdbId: x.imdbID,
    name: x.Title,
    year: x.Year.slice(0, 4),
    art: secure(x.Poster),
    link: "https://www.imdb.com/title/" + x.imdbID + "/",
  }));
  // OMDb answers ten at a time, for at most 100 pages.
  const more = page < 100 && page * 10 < Number(data.totalResults ?? 0);
  return {
    items: filterTitles(rows, { minYear: filters.minYear, maxYear: filters.maxYear }),
    next: more ? page + 1 : undefined,
  };
}

export interface OmdbTitle {
  imdbRating?: string;
  Plot?: string;
  Actors?: string;
  Director?: string;
  Writer?: string;
  totalSeasons?: string;
  Ratings?: { Source: string; Value: string }[];
}

export async function omdbTitle(imdbId: string, key: string, signal: AbortSignal) {
  const data = await omdb<OmdbTitle>({ i: imdbId, plot: "full" }, key, signal);
  if (data.Response === "False") throw new ServiceError("OMDb doesn’t know this title.");
  return data;
}

export async function omdbEpisodes(
  imdbId: string,
  season: number,
  key: string,
  signal: AbortSignal,
): Promise<Episode[]> {
  const data = await omdb<{
    Episodes?: {
      Title: string;
      Episode: string;
      Released: string;
      imdbID?: string;
      imdbRating?: string;
    }[];
  }>({ i: imdbId, Season: String(season) }, key, signal);
  return (data.Episodes ?? []).map((x) => ({
    number: Number(x.Episode),
    rating: episodeRating("IMDb", x.imdbRating),
    link:
      x.imdbID && /^tt\d+$/.test(x.imdbID) ? `https://www.imdb.com/title/${x.imdbID}/` : undefined,
    name: x.Title,
    date: x.Released,
  }));
}
