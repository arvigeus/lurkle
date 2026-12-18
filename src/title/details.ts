// Everything a title page loads beyond the item itself. Each section loads on
// its own, so one failing service leaves the rest of the page intact.
import { ApiLimitError } from "../lib/http";
import type { Title } from "../media";
import type { Keys } from "../settings/services";
import { mdblistRatings, mergeRatings, omdbRatings, rating, type Rating } from "../sources/ratings";
import { tmdbServices, watchmodeServices, type Service } from "../sources/services";
import type { Episode, TitleDetails } from "../sources/types";

// Catalog code loads when a title needs it: most pages use one or two catalogs.
const anilist = () => import("../sources/anilist");
const cinemeta = () => import("../sources/cinemeta");
const mal = () => import("../sources/mal");
const omdb = () => import("../sources/omdb");
const tmdb = () => import("../sources/tmdb");
const tvmaze = () => import("../sources/tvmaze");

const isEmpty = (value: unknown) =>
  value === undefined || value === "" || (Array.isArray(value) && !value.length);

/** The primary source's values, with the fallback's where the primary has none. */
export function mergeDetails(primary: TitleDetails, fallback: TitleDetails): TitleDetails {
  const merged = { ...fallback };
  for (const [key, value] of Object.entries(primary))
    if (!isEmpty(value)) Object.assign(merged, { [key]: value });
  return merged;
}

/** A failure of an optional source leaves its part out. Cancellation still stops the page. */
async function optional<T>(
  signal: AbortSignal,
  load: () => Promise<T>,
  notify?: (message: string) => void,
): Promise<T | undefined> {
  try {
    return await load();
  } catch (error) {
    if (signal.aborted) throw error;
    if (error instanceof ApiLimitError)
      notify?.("MyAnimeList details unavailable. " + error.message);
    return undefined;
  }
}

/** The TMDB ID of a title, looked up by IMDb ID when the catalog didn't give one. */
async function tmdbIdOf(title: Title, token: string, signal: AbortSignal) {
  if (title.tmdbId) return title.tmdbId;
  const imdbId = title.imdbId;
  if (!imdbId) return;
  const found = await optional(signal, async () => (await tmdb()).tmdbFind(imdbId, token, signal));
  return found?.space === title.space ? found.tmdbId : undefined;
}

export async function loadDetails(
  title: Title,
  keys: Keys,
  signal: AbortSignal,
  notify: (message: string) => void,
): Promise<TitleDetails> {
  const { ref, space } = title;
  if (ref.source === "anime") {
    const client = keys.mal;
    const [fromAnilist, fromMal] = await Promise.all([
      anilist().then((m) => m.anilistDetails(ref.id, signal)),
      client
        ? optional(signal, async () => (await mal()).malDetails(ref.id, client, signal), notify)
        : undefined,
    ]);
    return mergeDetails(fromMal ?? {}, fromAnilist);
  }
  const token = keys.tmdb;
  const tmdbId = token ? await tmdbIdOf(title, token, signal) : undefined;
  const fromTmdb =
    token && tmdbId ? await (await tmdb()).tmdbDetails(space, tmdbId, token, signal) : undefined;
  if (ref.source === "tvmaze") {
    const fromTvmaze = await (await tvmaze()).tvmazeDetails(ref.id, signal);
    return mergeDetails(fromTmdb ?? {}, fromTvmaze);
  }
  if (fromTmdb) return fromTmdb;
  const imdbId = title.imdbId;
  return imdbId ? (await cinemeta()).cinemetaDetails(space, imdbId, signal) : {};
}

export interface RatingInputs {
  title: Title;
  details: TitleDetails;
  keys: Keys;
}

/** Scores from every source the keys allow, one per site. */
export async function loadRatings(
  { title, details, keys }: RatingInputs,
  signal: AbortSignal,
): Promise<Rating[]> {
  const imdbId = details.imdbId ?? title.imdbId;
  const series = title.space === "series";
  const malId = title.ref.source === "anime" ? title.ref.id : undefined;
  const fromTmdbCatalog = !malId && !!(title.tmdbId || details.tmdbId);
  const { omdb: omdbKey, mdblist: mdblistKey } = keys;
  const [fromOmdb, fromMdblist, jikan] = await Promise.all([
    imdbId && omdbKey
      ? optional(signal, async () => (await omdb()).omdbTitle(imdbId, omdbKey, signal))
      : undefined,
    imdbId && mdblistKey
      ? optional(signal, () => mdblistRatings(imdbId, series, mdblistKey, signal))
      : undefined,
    malId && details.malScore === undefined
      ? optional(signal, async () => (await mal()).jikanScore(malId, signal))
      : undefined,
  ]);
  return mergeRatings(
    [rating("mal", details.malScore ?? jikan)],
    // Only TMDB's own score counts as TMDB's; other catalogs' averages aren't shown as one.
    fromTmdbCatalog ? [rating("tmdb", details.rating ?? title.rating)] : [],
    [rating("imdb", details.imdbRating)],
    fromOmdb ? omdbRatings(fromOmdb) : [],
    fromMdblist ?? [],
  );
}

/** Episodes of one season, from the catalog that knows them best. */
export async function loadEpisodes(
  title: Title,
  details: TitleDetails,
  season: number,
  keys: Keys,
  signal: AbortSignal,
): Promise<Episode[]> {
  const { ref } = title;
  if (ref.source === "anime") {
    const { animeEpisodes } = await import("../sources/animeEpisodes");
    return animeEpisodes(ref.id, details.episodeCount ?? title.episodeCount, signal);
  }
  const tmdbId = details.tmdbId ?? title.tmdbId;
  if (keys.tmdb && tmdbId) return (await tmdb()).tmdbEpisodes(tmdbId, season, keys.tmdb, signal);
  const listed = details.episodes?.get(season);
  if (listed) return listed;
  if (ref.source === "tvmaze") return (await tvmaze()).tvmazeEpisodes(ref.id, season, signal);
  const imdbId = details.imdbId ?? title.imdbId;
  if (imdbId && keys.omdb) return (await omdb()).omdbEpisodes(imdbId, season, keys.omdb, signal);
  return [];
}

/** Streaming services in the region: Watchmode's with a key, else TMDB's JustWatch data. */
export async function loadServices(
  title: Title,
  details: TitleDetails,
  keys: Keys,
  region: string,
  signal: AbortSignal,
): Promise<Service[]> {
  const imdbId = details.imdbId ?? title.imdbId;
  const key = keys.watchmode;
  if (key && imdbId) {
    const found = await optional(signal, () => watchmodeServices(imdbId, region, key, signal));
    if (found?.length) return found;
  }
  return tmdbServices(details.watchProviders?.[region]);
}
