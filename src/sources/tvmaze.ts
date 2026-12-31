// TVmaze: series without a key.
import { episodeRating } from "./types";
import { getJson, ServiceError } from "../lib/http";
import { plainText, yearOf } from "../lib/text";
import type { Title } from "../media";
import { filterTitles } from "./filmFilters";
import {
  PAGE_SIZE,
  type Episode,
  type Filters,
  type Page,
  type Person,
  type TitleDetails,
} from "./types";

const API = "https://api.tvmaze.com/";

interface Show {
  id: number;
  name: string;
  url?: string;
  genres?: string[];
  premiered?: string | null;
  rating?: { average?: number | null };
  network?: { country?: { code?: string } | null } | null;
  webChannel?: { country?: { code?: string } | null } | null;
  image?: { medium?: string; original?: string } | null;
  summary?: string | null;
  externals?: { imdb?: string | null };
  officialSite?: string | null;
  averageRuntime?: number | null;
  runtime?: number | null;
}

function title(x: Show): Title {
  const country = x.network?.country?.code || x.webChannel?.country?.code;
  return {
    kind: "title",
    space: "series",
    ref: { source: "tvmaze", id: x.id },
    imdbId: x.externals?.imdb || undefined,
    name: x.name,
    year: yearOf(x.premiered),
    art: x.image?.medium,
    overview: plainText(x.summary),
    genres: x.genres,
    rating: x.rating?.average ?? undefined,
    countries: country ? [country] : undefined,
    link: x.url,
  };
}

/**
 * The show index comes in batches of up to 250 that cover ranges of IDs.
 * Deleted shows leave gaps, so a batch's real size is known only once loaded.
 * This cache maps app pages of 25 onto those batches.
 */
export class ShowIndex {
  private sizes: number[] = [];
  private last?: { index: number; shows: Show[] };

  async page(page: number, signal: AbortSignal): Promise<{ shows: Show[]; more: boolean }> {
    let offset = (page - 1) * PAGE_SIZE;
    const entries: Show[] = [];
    // One extra entry tells whether another page follows.
    for (let index = 0; entries.length <= PAGE_SIZE; index++) {
      const known = this.sizes[index];
      if (known === 0) break;
      if (known !== undefined && offset >= known) {
        offset -= known;
        continue;
      }
      const shows = await this.batch(index, signal);
      if (!shows) break;
      entries.push(...shows.slice(offset, offset + PAGE_SIZE + 1 - entries.length));
      offset = Math.max(0, offset - shows.length);
    }
    return { shows: entries.slice(0, PAGE_SIZE), more: entries.length > PAGE_SIZE };
  }

  private async batch(index: number, signal: AbortSignal): Promise<Show[] | undefined> {
    if (this.last?.index === index) return this.last.shows;
    let shows: Show[];
    try {
      shows = await getJson<Show[]>(API + "shows?page=" + index, { signal });
    } catch (error) {
      // The index ends with a 404.
      if (error instanceof ServiceError && error.status === 404) {
        this.sizes[index] = 0;
        return;
      }
      throw error;
    }
    this.sizes[index] = shows.length;
    this.last = { index, shows };
    return shows.length ? shows : undefined;
  }
}

const index = new ShowIndex();

export async function browseTvmaze(
  query: string,
  page: number,
  filters: Filters,
  signal: AbortSignal,
): Promise<Page<Title>> {
  if (query) {
    // A search returns every match at once.
    const results = await getJson<{ show: Show }[]>(
      API + "search/shows?q=" + encodeURIComponent(query),
      { signal },
    );
    const rows = filterTitles(
      results.map((r) => title(r.show)),
      filters,
    );
    const start = (page - 1) * PAGE_SIZE;
    return {
      items: rows.slice(start, start + PAGE_SIZE),
      next: rows.length > start + PAGE_SIZE ? page + 1 : undefined,
    };
  }
  const { shows, more } = await index.page(page, signal);
  return { items: filterTitles(shows.map(title), filters), next: more ? page + 1 : undefined };
}

export async function tvmazeTitle(id: number, signal: AbortSignal) {
  return title(await getJson<Show>(API + "shows/" + id, { signal }));
}

/** The TVmaze series of an IMDb ID, if TVmaze knows it. */
export async function tvmazeByImdb(imdbId: string, signal: AbortSignal) {
  try {
    return title(await getJson<Show>(API + "lookup/shows?imdb=" + imdbId, { signal }));
  } catch (error) {
    if (error instanceof ServiceError) return;
    throw error;
  }
}

export async function tvmazeDetails(id: number, signal: AbortSignal): Promise<TitleDetails> {
  const x = await getJson<
    Show & {
      _embedded?: {
        crew?: {
          type: string;
          person: { name: string; url?: string; image?: { medium?: string } | null };
        }[];
        cast?: {
          person: { name: string; url?: string; image?: { medium?: string } | null };
          character: { name: string };
        }[];
        images?: { type: string; resolutions: { original?: { url: string } } }[];
        seasons?: { number: number; name?: string }[];
      };
    }
  >(API + "shows/" + id + "?embed[]=cast&embed[]=crew&embed[]=images&embed[]=seasons", { signal });
  const embedded = x._embedded ?? {};
  const gallery = (embedded.images ?? [])
    .filter((image) => image.type === "background")
    .flatMap((image) => (image.resolutions.original ? [image.resolutions.original.url] : []));
  return {
    imdbId: x.externals?.imdb || undefined,
    gallery,
    backdrop: gallery[0],
    runtime: x.averageRuntime || x.runtime || undefined,
    officialSite: x.officialSite || undefined,
    seasons: embedded.seasons?.map((s) => ({
      number: s.number,
      name: s.name || "Season " + s.number,
    })),
    crew: embedded.crew?.map((p) => ({
      name: p.person.name,
      role: p.type,
      art: p.person.image?.medium,
      link: p.person.url,
    })),
    cast: embedded.cast?.map((p) => ({
      name: p.person.name,
      role: p.character.name ? "as " + p.character.name : undefined,
      art: p.person.image?.medium,
      link: p.person.url,
    })),
  };
}

export async function tvmazeEpisodes(
  id: number,
  season: number,
  signal: AbortSignal,
): Promise<Episode[]> {
  const rows = await getJson<
    {
      season: number;
      number: number | null;
      url?: string;
      rating?: { average?: number | null };
      name?: string;
      summary?: string | null;
      airdate?: string;
      image?: { medium?: string } | null;
    }[]
  >(API + "shows/" + id + "/episodes", { signal });
  return rows
    .filter((x) => x.season === season && x.number)
    .map((x) => ({
      number: x.number!,
      link: x.url,
      rating: episodeRating("TVmaze", x.rating?.average),
      name: x.name,
      overview: plainText(x.summary),
      date: x.airdate,
      art: x.image?.medium,
    }));
}

export async function searchTvmazePeople(
  query: string,
  signal: AbortSignal,
): Promise<Page<Person>> {
  const rows = await getJson<
    { person: { id: number; name: string; image?: Show["image"]; birthday?: string | null } }[]
  >(API + "search/people?q=" + encodeURIComponent(query), { signal });
  return {
    items: rows.map(({ person: p }) => ({
      name: p.name,
      art: p.image?.medium,
      role: p.birthday?.slice(0, 4),
      tvmazePerson: p.id,
    })),
  };
}

export async function tvmazeCredits(id: number, signal: AbortSignal) {
  const credits = await Promise.all(
    ["cast", "crew"].map(async (kind) => {
      const rows = await getJson<{ type?: string; _embedded?: { show?: Show } }[]>(
        API + "people/" + id + "/" + kind + "credits?embed=show",
        { signal },
      );
      const seen = new Set<string>();
      return rows.flatMap((row) => {
        const show = row._embedded?.show;
        if (!show) return [];
        const job = row.type || "Cast";
        const key = show.id + "-" + job;
        if (seen.has(key)) return [];
        seen.add(key);
        return [{ title: title(show), job }];
      });
    }),
  );
  return credits.flat();
}
