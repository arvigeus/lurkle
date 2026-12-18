// Scores from several sites, shown in one fixed order with each site's icon.
import { getJson } from "../lib/http";
import type { OmdbTitle } from "./omdb";

export type RatingSite = "mal" | "tmdb" | "imdb" | "rt" | "rt_audience" | "metacritic";
const ORDER: RatingSite[] = ["mal", "tmdb", "imdb", "rt", "rt_audience", "metacritic"];

export interface Rating {
  site: RatingSite;
  /** As the site shows it, such as "8.7", "94%" or "74". */
  value: string;
  /** 0–100, for choosing Rotten Tomatoes' icon. */
  score: number;
}

/** Names the sources use for the same site. */
const ALIASES: Record<string, RatingSite> = {
  "internet movie database": "imdb",
  imdb: "imdb",
  "rotten tomatoes": "rt",
  tomatoes: "rt",
  rt: "rt",
  tomatoesaudience: "rt_audience",
  popcorn: "rt_audience",
  audience: "rt_audience",
  metacritic: "metacritic",
  tmdb: "tmdb",
  themoviedb: "tmdb",
  mal: "mal",
  myanimelist: "mal",
};

/** A score in any common shape — "7.9/10", "94%", "74/100", 7.9 — out of 100. */
export function parseScore(value: string | number): number | undefined {
  if (typeof value === "number") return value > 10 ? value : value * 10;
  const match = /^\s*(\d+(?:\.\d+)?)\s*(%|\/\s*(\d+))?\s*$/.exec(value);
  if (!match) return;
  const n = Number(match[1]);
  const scale = match[2] === "%" ? 100 : match[3] ? Number(match[3]) : n > 10 ? 100 : 10;
  return scale > 0 ? (n / scale) * 100 : undefined;
}

function display(site: RatingSite, score: number): string {
  if (site === "rt" || site === "rt_audience") return Math.round(score) + "%";
  if (site === "metacritic") return String(Math.round(score));
  return (score / 10).toFixed(1);
}

export function rating(
  site: string,
  value: string | number | undefined | null,
): Rating | undefined {
  const name = site.toLowerCase().trim();
  const key = ALIASES[name] ?? ALIASES[name.replace(/[\s_-]+/g, "")];
  if (!key || value == null || value === "" || value === "N/A") return;
  const score = parseScore(value);
  if (score === undefined || score <= 0 || score > 100) return;
  return { site: key, value: display(key, score), score };
}

/** One rating per site, in display order. Earlier lists win. */
export function mergeRatings(...lists: (Rating | undefined)[][]): Rating[] {
  const bySite = new Map<RatingSite, Rating>();
  for (const item of lists.flat()) if (item && !bySite.has(item.site)) bySite.set(item.site, item);
  return ORDER.flatMap((site) => bySite.get(site) ?? []);
}

export function omdbRatings(x: OmdbTitle): (Rating | undefined)[] {
  return [rating("imdb", x.imdbRating), ...(x.Ratings ?? []).map((r) => rating(r.Source, r.Value))];
}

/** MDBList's scores, which include Rotten Tomatoes' audience score. */
export async function mdblistRatings(
  imdbId: string,
  series: boolean,
  key: string,
  signal: AbortSignal,
): Promise<(Rating | undefined)[]> {
  const data = await getJson<{ ratings?: { source: string; value?: number | null }[] }>(
    "https://api.mdblist.com/imdb/" +
      (series ? "show" : "movie") +
      "/" +
      imdbId +
      "/?apikey=" +
      encodeURIComponent(key),
    { signal, secret: true },
  );
  return (data.ratings ?? []).map((r) => rating(r.source, r.value));
}

/** Address of a site's page for the title. */
export function ratingLink(
  site: RatingSite,
  ids: { imdbId?: string; tmdbId?: number; malId?: number; series: boolean; name: string },
): string | undefined {
  const query = encodeURIComponent(ids.name);
  switch (site) {
    case "imdb":
      return ids.imdbId && "https://www.imdb.com/title/" + ids.imdbId + "/";
    case "tmdb":
      return ids.tmdbId
        ? "https://www.themoviedb.org/" + (ids.series ? "tv/" : "movie/") + ids.tmdbId
        : undefined;
    case "mal":
      return ids.malId ? "https://myanimelist.net/anime/" + ids.malId : undefined;
    case "rt":
    case "rt_audience":
      return "https://www.rottentomatoes.com/search?search=" + query;
    case "metacritic":
      return "https://www.metacritic.com/search/" + query + "/";
  }
}

/** Icon of a rating; Rotten Tomatoes' depends on the score. */
export function ratingIcon(r: Rating): string {
  if (r.site === "rt")
    return r.score >= 75 ? "rt_certified" : r.score >= 60 ? "rt_fresh" : "rt_rotten";
  if (r.site === "rt_audience")
    return r.score >= 90
      ? "rt_audience_hot"
      : r.score >= 60
        ? "rt_audience_positive"
        : "rt_audience_negative";
  return r.site;
}
