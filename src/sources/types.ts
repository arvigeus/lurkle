// Shapes shared by the catalog modules in this folder.
import type { Title } from "../media";

/** One page of a catalog. `next` continues it; without one the list has ended. */
export interface Page<T> {
  items: T[];
  next?: number | string;
}

/** Filter values from the address, by field key. */
export type Filters = Readonly<Record<string, string | undefined>>;

export const PAGE_SIZE = 25;

/** A page of a list that is already complete. */
export function paginate<T>(items: readonly T[], page: number): Page<T> {
  const start = (page - 1) * PAGE_SIZE;
  return {
    items: items.slice(start, start + PAGE_SIZE),
    next: items.length > start + PAGE_SIZE ? page + 1 : undefined,
  };
}

export interface Person {
  name: string;
  role?: string;
  art?: string;
  /** TMDB person, whose credits can be listed. */
  tmdbPerson?: number;
  tvmazePerson?: number;
  anilistStaff?: number;
  anilistCharacter?: number;
  manga?: boolean;
  link?: string;
}

export interface Video {
  name: string;
  url: string;
}

export interface Season {
  number: number;
  name: string;
}

export function episodeRating(source: string, value?: number | string | null) {
  const score = Number(value);
  return score > 0 && score <= 10 ? { source, score } : undefined;
}

export interface Episode {
  rating?: { source: string; score: number };
  link?: string;
  number: number;
  name?: string;
  overview?: string;
  date?: string;
  art?: string;
}

/** Everything a title page can show beyond the row it opened from. */
export interface TitleDetails {
  overview?: string;
  backdrop?: string;
  logo?: string;
  gallery?: string[];
  genres?: string[];
  /** Minutes, or the catalog's own text such as "2h 35min". */
  runtime?: number | string;
  countries?: string[];
  rating?: number;
  votes?: number;
  imdbId?: string;
  tmdbId?: number;
  anilistId?: number;
  malScore?: number;
  imdbRating?: string;
  moreCredits?: boolean;
  cast?: Person[];
  crew?: Person[];
  directors?: Person[];
  writers?: Person[];
  creators?: Person[];
  studios?: string[];
  trailers?: Video[];
  seasons?: Season[];
  /** Episodes the details already carry, by season, so the Episodes tab needs no request. */
  episodes?: Map<number, Episode[]>;
  episodeCount?: number;
  collection?: { id: number; name: string };
  related?: Title[];
  recommended?: Title[];
  /** TMDB's JustWatch data, by region. */
  watchProviders?: Record<string, TmdbWatchRegion>;
  officialSite?: string;
  wikidata?: string;
  premiere?: string;
  sourceMaterial?: string;
  ageRating?: string;
  background?: string;
}

export interface TmdbWatchRegion {
  link?: string;
  flatrate?: { provider_name: string }[];
  rent?: { provider_name: string }[];
  buy?: { provider_name: string }[];
  free?: { provider_name: string }[];
  ads?: { provider_name: string }[];
}
