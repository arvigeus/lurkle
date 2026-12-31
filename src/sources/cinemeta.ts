// Cinemeta, Stremio's public catalog: popular movies without a key, and details
// for any title with an IMDb ID.
import { episodeRating } from "./types";
import { getJson } from "../lib/http";
import { codeForName } from "../lib/regions";
import { yearOf } from "../lib/text";
import { youtubeVideo } from "../lib/url";
import type { Title } from "../media";
import type { Episode, Filters, Page, TitleDetails } from "./types";

const API = "https://v3-cinemeta.strem.io/";

/** Cinemeta lists popular movies 50 at a time, for thousands of pages. */
const CINEMETA_PAGE = 50;

interface Meta {
  id: string;
  imdb_id?: string;
  name: string;
  poster?: string;
  background?: string;
  logo?: string;
  description?: string;
  releaseInfo?: string;
  genres?: string[];
  runtime?: string;
  cast?: string[];
  director?: string[] | string;
  writer?: string[] | string;
  country?: string;
  imdbRating?: string;
  trailers?: { source: string; type: string }[];
  videos?: {
    season?: number;
    episode?: number;
    rating?: number | string;
    tvdb_id?: number | string;
    imdb_id?: string;
    name?: string;
    title?: string;
    released?: string;
    thumbnail?: string;
    overview?: string;
    description?: string;
  }[];
}

function title(x: Meta, space: "movies" | "series"): Title {
  const imdbId = x.imdb_id || x.id;
  return {
    kind: "title",
    space,
    ref: { source: "imdb", id: imdbId },
    imdbId,
    name: x.name,
    year: yearOf(x.releaseInfo),
    art: x.poster,
    backdrop: x.background,
    overview: x.description,
    genres: x.genres,
    link: "https://www.imdb.com/title/" + imdbId + "/",
  };
}

/** A page of popular movies. Cinemeta filters by genre itself; its search has one page. */
export async function browseCinemeta(
  query: string,
  page: number,
  filters: Filters,
  signal: AbortSignal,
): Promise<Page<Title>> {
  // Stremio's extra arguments, such as genre=Drama&skip=50.
  const extra = new URLSearchParams();
  if (query) extra.set("search", query);
  else {
    if (filters.genre) extra.set("genre", filters.genre);
    if (page > 1) extra.set("skip", String((page - 1) * CINEMETA_PAGE));
  }
  const path = extra.size ? "/" + extra.toString().replaceAll("+", "%20") : "";
  const { metas = [] } = await getJson<{ metas?: Meta[] }>(
    API + "catalog/movie/top" + path + ".json",
    { signal },
  );
  return {
    items: metas.filter((x) => /^tt\d+$/.test(x.imdb_id || x.id)).map((x) => title(x, "movies")),
    next: !query && metas.length > 0 ? page + 1 : undefined,
  };
}

async function meta(kind: "movie" | "series", imdbId: string, signal: AbortSignal) {
  const { meta } = await getJson<{ meta?: Meta }>(API + "meta/" + kind + "/" + imdbId + ".json", {
    signal,
  });
  return meta;
}

/** A title by IMDb ID, or undefined when Cinemeta doesn't know it as this kind. */
export async function cinemetaTitle(
  space: "movies" | "series",
  imdbId: string,
  signal: AbortSignal,
) {
  const x = await meta(space === "movies" ? "movie" : "series", imdbId, signal);
  return x?.name ? title(x, space) : undefined;
}

/**
 * Cinemeta answers a movie request for any ID, but a series request only for
 * series, which tells the two apart.
 */
export async function isCinemetaSeries(imdbId: string, signal: AbortSignal) {
  return !!(await meta("series", imdbId, signal))?.name;
}

const list = (value: string[] | string | undefined) =>
  Array.isArray(value) ? value : value ? [value] : [];

export async function cinemetaDetails(
  space: "movies" | "series",
  imdbId: string,
  signal: AbortSignal,
): Promise<TitleDetails> {
  const x = await meta(space === "movies" ? "movie" : "series", imdbId, signal);
  if (!x) return {};
  const episodes = new Map<number, Episode[]>();
  for (const video of x.videos ?? []) {
    if (!video.season || !video.episode) continue;
    const season = episodes.get(video.season) ?? [];
    season.push({
      number: video.episode,
      rating: episodeRating("Cinemeta", video.rating),
      link:
        video.imdb_id && video.imdb_id !== imdbId && /^tt\d+$/.test(video.imdb_id)
          ? `https://www.imdb.com/title/${video.imdb_id}/`
          : /^[1-9]\d*$/.test(String(video.tvdb_id))
            ? `https://thetvdb.com/dereferrer/episode/${video.tvdb_id}`
            : undefined,
      name: video.name || video.title,
      overview: video.overview || video.description,
      date: video.released?.slice(0, 10),
      art: video.thumbnail,
    });
    episodes.set(video.season, season);
  }
  for (const season of episodes.values()) season.sort((a, b) => a.number - b.number);
  return {
    imdbId,
    logo: x.logo,
    backdrop: x.background,
    overview: x.description,
    genres: x.genres,
    runtime: x.runtime,
    cast: list(x.cast).map((name) => ({ name })),
    directors: list(x.director).map((name) => ({ name })),
    writers: list(x.writer).map((name) => ({ name })),
    // One string, such as "Canada, United States".
    countries: (x.country ?? "")
      .split(",")
      .map((name) => codeForName(name) || name.trim())
      .filter(Boolean),
    imdbRating: x.imdbRating,
    trailers: (x.trailers ?? []).flatMap((t) => {
      const url = youtubeVideo(t.source);
      return url ? [{ name: t.type || "Trailer", url }] : [];
    }),
    seasons: [...episodes.keys()]
      .sort((a, b) => a - b)
      .map((number) => ({ number, name: "Season " + number })),
    episodes: episodes.size ? episodes : undefined,
  };
}
