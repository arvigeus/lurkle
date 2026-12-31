// TMDB: the full movie and series catalog, for people with a key.
import { episodeRating } from "./types";
import { getJson, type RequestOptions } from "../lib/http";
import { youtubeVideo } from "../lib/url";
import { yearOf } from "../lib/text";
import type { Title } from "../media";
import { TMDB_GENRES } from "./genres";
import { filterTitles } from "./filmFilters";
import type { Episode, Filters, Page, Person, TitleDetails, TmdbWatchRegion } from "./types";

const API = "https://api.themoviedb.org/3/";

/**
 * Call TMDB with a v4 read token, sent as a bearer header, or a v3 key, which
 * TMDB only accepts in the address.
 */
export function tmdb<T>(path: string, token: string, signal?: AbortSignal): Promise<T> {
  const options: RequestOptions = { signal, secret: true };
  if (/^[a-f0-9]{32}$/i.test(token))
    return getJson(API + path + (path.includes("?") ? "&" : "?") + "api_key=" + token, options);
  return getJson(API + path, { ...options, headers: { Authorization: "Bearer " + token } });
}

const image = (path: string | null | undefined, size = "w342") =>
  path ? "https://image.tmdb.org/t/p/" + size + path : undefined;

interface TmdbTitle {
  id: number;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string;
  genre_ids?: number[];
  origin_country?: string[];
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  media_type?: string;
  adult?: boolean;
}

export function tmdbTitle(x: TmdbTitle, space: "movies" | "series"): Title {
  const names = Object.entries(TMDB_GENRES[space]);
  return {
    kind: "title",
    space,
    ref: { source: "tmdb", id: x.id },
    tmdbId: x.id,
    name: x.title || x.name || "Untitled",
    year: yearOf(x.release_date || x.first_air_date),
    art: image(x.poster_path),
    backdrop: image(x.backdrop_path, "original"),
    overview: x.overview || undefined,
    genres: x.genre_ids
      ?.map((id) => names.find(([, value]) => value === id)?.[0])
      .filter((name) => name !== undefined),
    countries: x.origin_country,
    rating: x.vote_average,
    votes: x.vote_count,
    popularity: x.popularity,
    link: "https://www.themoviedb.org/" + (space === "movies" ? "movie/" : "tv/") + x.id,
  };
}

const kindOf = (space: "movies" | "series") => (space === "movies" ? "movie" : "tv");

/** Discover or search parameters for one page. Filters apply to discovery only. */
export function tmdbListPath(space: "movies" | "series", query: string, page: number, f: Filters) {
  const kind = kindOf(space);
  const date = kind === "tv" ? "first_air_date" : "primary_release_date";
  const params = new URLSearchParams({ include_adult: "false", page: String(page) });
  if (query) {
    params.set("query", query);
    return "search/" + kind + "?" + params;
  }
  const sort: Record<string, string> = {
    rating: "vote_average.desc",
    votes: "vote_count.desc",
    newest: date + ".desc",
    oldest: date + ".asc",
  };
  params.set("sort_by", sort[f.sort ?? ""] ?? "popularity.desc");
  const genre = f.genre ? TMDB_GENRES[space][f.genre] : undefined;
  if (genre) params.set("with_genres", String(genre));
  if (f.country) params.set("with_origin_country", f.country.toUpperCase());
  if (f.language) params.set("with_original_language", f.language);
  const shorts = space === "movies" && f.shorts === "1";
  const min = f.minRuntime || (shorts ? "1" : "");
  const max = shorts ? String(Math.min(Number(f.maxRuntime || 40), 40)) : f.maxRuntime;
  if (min) params.set("with_runtime.gte", min);
  if (max) params.set("with_runtime.lte", max);
  if (f.service && f.region) {
    params.set("watch_region", f.region);
    params.set("with_watch_providers", f.service);
  }
  if (f.rating) params.set("vote_average.gte", f.rating);
  if (f.votes) params.set("vote_count.gte", f.votes);
  if (f.minYear) params.set(date + ".gte", f.minYear + "-01-01");
  if (f.maxYear) params.set(date + ".lte", f.maxYear + "-12-31");
  return "discover/" + kind + "?" + params;
}

/** TMDB serves at most 500 pages of any list. */
const MAX_PAGES = 500;

export async function browseTmdb(
  space: "movies" | "series",
  query: string,
  page: number,
  filters: Filters,
  token: string,
  signal: AbortSignal,
): Promise<Page<Title>> {
  const data = await tmdb<{ results: TmdbTitle[]; total_pages?: number }>(
    tmdbListPath(space, query, page, filters),
    token,
    signal,
  );
  const rows = data.results.map((x) => tmdbTitle(x, space));
  return {
    // Searches can't filter on TMDB's side.
    items: query ? filterTitles(rows, filters) : rows,
    next: page < Math.min(data.total_pages ?? 1, MAX_PAGES) ? page + 1 : undefined,
  };
}

interface TmdbPerson {
  id: number;
  name: string;
  character?: string;
  job?: string;
  roles?: { character: string }[];
  jobs?: { job: string }[];
  profile_path?: string | null;
}

interface TmdbDetails extends TmdbTitle {
  imdb_id?: string;
  runtime?: number;
  episode_run_time?: number[];
  genres?: { name: string }[];
  production_countries?: { iso_3166_1: string }[];
  created_by?: TmdbPerson[];
  aggregate_credits?: TmdbDetails["credits"];
  credits?: { cast?: TmdbPerson[]; crew?: TmdbPerson[] };
  images?: {
    logos?: { file_path: string; iso_639_1: string | null }[];
    backdrops?: { file_path: string }[];
  };
  external_ids?: { imdb_id?: string | null; wikidata_id?: string | null };
  videos?: { results?: { site: string; type: string; key: string; name: string }[] };
  seasons?: { season_number: number; name: string }[];
  belongs_to_collection?: { id: number; name: string } | null;
  recommendations?: { results?: TmdbTitle[] };
  "watch/providers"?: { results?: Record<string, TmdbWatchRegion> };
}

const person = (p: TmdbPerson): Person => ({
  name: p.name,
  role: p.character ? "as " + p.character : p.job || undefined,
  art: image(p.profile_path, "w185"),
  tmdbPerson: p.id,
});

/** One person per name, in order. */
const distinct = (people: Person[]) =>
  people.filter((p, index) => people.findIndex((q) => q.name === p.name) === index);

export async function tmdbDetails(
  space: "movies" | "series",
  id: number,
  token: string,
  signal: AbortSignal,
): Promise<TitleDetails> {
  const x = await tmdb<TmdbDetails>(
    kindOf(space) +
      "/" +
      id +
      "?append_to_response=" +
      (space === "series" ? "aggregate_credits" : "credits") +
      ",images,external_ids,videos,recommendations,watch/providers&include_image_language=en,null",
    token,
    signal,
  );
  const credits = x.aggregate_credits ?? x.credits;
  const crew = (credits?.crew ?? []).flatMap((p) =>
    p.jobs?.length ? p.jobs.map(({ job }) => ({ ...p, job })) : [p],
  );
  const logo = x.images?.logos?.find((l) => l.iso_639_1 === "en") ?? x.images?.logos?.[0];
  return {
    overview: x.overview || undefined,
    backdrop: image(x.backdrop_path, "original"),
    logo: image(logo?.file_path, "w500"),
    gallery: (x.images?.backdrops ?? []).slice(0, 14).map((i) => image(i.file_path, "w1280")!),
    imdbId: x.external_ids?.imdb_id || x.imdb_id || undefined,
    tmdbId: x.id,
    genres: x.genres?.map((g) => g.name),
    runtime: x.runtime || x.episode_run_time?.[0],
    countries: x.production_countries?.map((c) => c.iso_3166_1),
    rating: x.vote_average,
    votes: x.vote_count,
    cast: (credits?.cast ?? []).map((p) =>
      person({
        ...p,
        character:
          p.roles
            ?.map((r) => r.character)
            .filter(Boolean)
            .join(" / ") || p.character,
      }),
    ),
    crew: crew.map(person),
    directors: distinct(crew.filter((p) => p.job === "Director").map(person)),
    writers: distinct(crew.filter((p) => p.job === "Screenplay" || p.job === "Writer").map(person)),
    creators: x.created_by?.map(person),
    trailers: (x.videos?.results ?? [])
      .filter((v) => v.site === "YouTube" && v.type === "Trailer")
      .flatMap((v) => {
        const url = youtubeVideo(v.key);
        return url ? [{ name: v.name, url }] : [];
      }),
    seasons: x.seasons?.map((s) => ({ number: s.season_number, name: s.name })),
    collection: x.belongs_to_collection ?? undefined,
    recommended: (x.recommendations?.results ?? []).map((r) => tmdbTitle(r, space)),
    watchProviders: x["watch/providers"]?.results,
    wikidata: x.external_ids?.wikidata_id || undefined,
  };
}

export async function tmdbEpisodes(
  id: number,
  season: number,
  token: string,
  signal: AbortSignal,
): Promise<Episode[]> {
  const data = await tmdb<{
    episodes: {
      episode_number: number;
      vote_average?: number;
      vote_count?: number;
      name?: string;
      overview?: string;
      air_date?: string;
      still_path?: string | null;
    }[];
  }>("tv/" + id + "/season/" + season, token, signal);
  return data.episodes.map((x) => ({
    number: x.episode_number,
    rating: x.vote_count === 0 ? undefined : episodeRating("TMDB", x.vote_average),
    link: `https://www.themoviedb.org/tv/${id}/season/${season}/episode/${x.episode_number}`,
    name: x.name,
    overview: x.overview || undefined,
    date: x.air_date,
    art: image(x.still_path, "w300"),
  }));
}

export async function tmdbCollection(id: number, token: string, signal: AbortSignal) {
  const x = await tmdb<{ parts: TmdbTitle[] }>("collection/" + id, token, signal);
  return x.parts.map((part) => tmdbTitle(part, "movies"));
}

type Credit = TmdbTitle & { job?: string; character?: string };
export function filmography(cast: Credit[], crew: Credit[]) {
  const date = (x: Credit) => x.release_date || x.first_air_date || "";
  return [...cast.map((x) => ({ ...x, job: "Actor" })), ...crew]
    .filter((x) => (x.media_type === "movie" || x.media_type === "tv") && !x.adult)
    .sort((a, b) => date(b).localeCompare(date(a)))
    .map((x) => ({
      title: tmdbTitle(x, x.media_type === "tv" ? "series" : "movies"),
      job: x.job || "Crew",
      character: x.character,
    }));
}

export async function tmdbPerson(id: number, token: string, signal: AbortSignal) {
  const data = await tmdb<{
    name: string;
    biography?: string;
    combined_credits: { cast: Credit[]; crew?: Credit[] };
  }>("person/" + id + "?append_to_response=combined_credits", token, signal);
  return {
    name: data.name,
    biography: data.biography || undefined,
    credits: filmography(data.combined_credits.cast, data.combined_credits.crew ?? []),
  };
}

/** The TMDB title of an IMDb ID, which names movies and series alike. */
export async function tmdbFind(imdbId: string, token: string, signal: AbortSignal) {
  const found = await tmdb<{ movie_results?: TmdbTitle[]; tv_results?: TmdbTitle[] }>(
    "find/" + imdbId + "?external_source=imdb_id",
    token,
    signal,
  );
  const movie = found.movie_results?.[0];
  if (movie) return tmdbTitle(movie, "movies");
  const series = found.tv_results?.[0];
  if (series) return tmdbTitle(series, "series");
}

export async function tmdbTitleById(
  space: "movies" | "series",
  id: number,
  token: string,
  signal: AbortSignal,
) {
  return tmdbTitle(await tmdb<TmdbTitle>(kindOf(space) + "/" + id, token, signal), space);
}

export async function tmdbLanguages(token: string, signal: AbortSignal) {
  const rows = await tmdb<{ iso_639_1: string; english_name: string }[]>(
    "configuration/languages",
    token,
    signal,
  );
  return rows
    .map((x) => ({ value: x.iso_639_1, label: x.english_name }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export async function tmdbWatchServices(
  space: "movies" | "series",
  region: string,
  token: string,
  signal: AbortSignal,
) {
  const { results } = await tmdb<{ results: { provider_id: number; provider_name: string }[] }>(
    "watch/providers/" + kindOf(space) + "?watch_region=" + region,
    token,
    signal,
  );
  return results.map((x) => ({ value: String(x.provider_id), label: x.provider_name }));
}

export async function searchTmdbPeople(
  query: string,
  page: number,
  token: string,
  signal: AbortSignal,
): Promise<Page<Person>> {
  const params = new URLSearchParams({ query, page: String(page), include_adult: "false" });
  const data = await tmdb<{
    results: (TmdbPerson & { known_for_department?: string })[];
    total_pages: number;
  }>("search/person?" + params, token, signal);
  return {
    items: data.results.map((p) => ({ ...person(p), role: p.known_for_department })),
    next: page < Math.min(data.total_pages, 500) ? page + 1 : undefined,
  };
}
