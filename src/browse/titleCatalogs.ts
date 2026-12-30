// Which catalog answers Movies, Series and Books, and the filters each offers.
// The answer depends on the keys a person saved and on what they ask for.
import type { ArchiveShelf } from "../lib/bookIds";
import { ApiLimitError } from "../lib/http";
import { countryOptions } from "../lib/regions";
import type { Book, Title } from "../media";
import type { Keys } from "../settings/services";
import type { TitleSpace } from "../spaces";
import { filterTitles, SORTS } from "../sources/filmFilters";
import {
  ANIME_GENRES,
  ANIME_SEASONS,
  ANIME_STATUS,
  BOOK_SORTS,
  CINEMETA_GENRES,
  TMDB_GENRES,
  TVMAZE_GENRES,
} from "../sources/genres";
import type { Filters, Page } from "../sources/types";
import { choices, fromRecord, select, yearFields, type Field } from "./fields";

export interface TitleSelection {
  space: TitleSpace;
  /** Movies and Series can show the anime catalog instead. */
  anime: boolean;
  manga: boolean;
  shelf?: ArchiveShelf;
  query: string;
  searchBy?: string;
  filters: Filters;
}

export type TitleCatalog =
  | "tmdb"
  | "omdb"
  | "cinemeta"
  | "tvmaze"
  | "anime"
  | "openlibrary"
  | ArchiveShelf
  | "manga";

export function catalogOf(s: Omit<TitleSelection, "filters">, keys: Keys): TitleCatalog {
  if (s.space === "books") return s.manga ? "manga" : (s.shelf ?? "openlibrary");
  if (s.anime) return "anime";
  if (keys.tmdb) return "tmdb";
  if (s.query && keys.omdb) return "omdb";
  return s.space === "series" ? "tvmaze" : "cinemeta";
}

const rating: Field = {
  type: "number",
  key: "rating",
  label: "Minimum rating",
  min: 0,
  max: 10,
  step: 0.1,
};
const sortField = (sorts: Partial<Record<string, string>>) =>
  select("sort", "Order", fromRecord(sorts), "Default");

export function titleFields(
  s: Omit<TitleSelection, "filters">,
  keys: Keys,
  region: string,
): Field[] {
  const catalog = catalogOf(s, keys);
  const film = s.space === "books" ? "movies" : s.space;
  const searching = !!s.query;
  const archive: Field = { type: "toggle", key: "archive", label: "Internet Archive only" };
  switch (catalog) {
    case "audiobooks":
    case "periodicals":
    case "comics":
      return [
        ...yearFields(1),
        sortField({ newest: "Newest", oldest: "Oldest" }),
        ...(catalog === "audiobooks" ? [archive] : []),
      ];
    case "openlibrary":
      return [
        { type: "text", key: "subject", label: "Subject", placeholder: "Fantasy, history…" },
        {
          type: "text",
          key: "language",
          label: "Language",
          placeholder: "eng, fre…",
          pattern: "[a-zA-Z]{3}",
        },
        select("sort", "Order", fromRecord(BOOK_SORTS), "Relevance"),
        ...yearFields(1),
        archive,
      ];
    case "manga":
    case "anime":
      return [
        select("genre", "Genre", choices(ANIME_GENRES)),
        ...yearFields(1900),
        rating,
        ...(catalog === "anime" ? [select("season", "Season", fromRecord(ANIME_SEASONS))] : []),
        select(
          "status",
          "Status",
          fromRecord(
            catalog === "manga" ? { ...ANIME_STATUS, RELEASING: "Publishing" } : ANIME_STATUS,
          ),
        ),
        sortField({ ...SORTS, rating: "Highest score", votes: "Most listed" }),
      ];
    case "omdb":
      // OMDb's search results carry too little to filter by anything but year.
      return yearFields(1800);
    case "cinemeta":
      return [
        select("genre", "Genre", choices(CINEMETA_GENRES)),
        ...yearFields(1800),
        sortField({ newest: SORTS.newest, oldest: SORTS.oldest }),
      ];
    case "tvmaze":
      return [
        select("genre", "Genre", choices(TVMAZE_GENRES)),
        select("country", "Country", countryOptions()),
        ...yearFields(1800),
        rating,
        sortField({ rating: SORTS.rating, newest: SORTS.newest, oldest: SORTS.oldest }),
      ];
    case "tmdb": {
      const token = keys.tmdb!;
      const fields: Field[] = [
        select("genre", "Genre", choices(Object.keys(TMDB_GENRES[film]).sort())),
      ];
      // Movie search results carry no country.
      if (!searching || film === "series")
        fields.push(select("country", "Country", countryOptions()));
      fields.push(
        ...yearFields(1800),
        rating,
        { type: "number", key: "votes", label: "Minimum votes", min: 0 },
        sortField(SORTS),
      );
      if (!searching)
        fields.push(
          select("language", "Original language", async (signal) =>
            (await import("../sources/tmdb")).tmdbLanguages(token, signal),
          ),
          select(
            "service",
            "Available in " + region,
            async (signal) =>
              (await import("../sources/tmdb")).tmdbWatchServices(film, region, token, signal),
            "Any service",
          ),
          { type: "number", key: "minRuntime", label: "Min minutes", min: 1 },
          { type: "number", key: "maxRuntime", label: "Max minutes", min: 1 },
        );
      if (!searching && film === "movies")
        fields.push({ type: "toggle", key: "shorts", label: "Short films (1–40 min)" });
      return fields;
    }
  }
}

/**
 * One page of a selection, from the best catalog the keys allow. Each catalog's
 * code loads when it first answers.
 */
export async function browseTitles(
  s: TitleSelection,
  page: number,
  keys: Keys,
  region: string,
  signal: AbortSignal,
  notify: (message: string) => void,
): Promise<Page<Title | Book>> {
  const { space, query, filters } = s;
  if (space === "books" && s.manga)
    return (await import("../sources/anilist")).browseManga(query, page, filters, signal);
  if (space === "books" && s.shelf === "audiobooks" && filters.archive !== "1")
    return (await import("../sources/appleAudiobooks")).browseAudiobooks(
      query,
      page,
      filters,
      signal,
      region,
      s.searchBy,
      notify,
    );
  if (space === "books" && s.shelf === "periodicals") {
    const source = filters.periodicalSource;
    if (source === "openlibrary") {
      const sort = filters.sort === "newest" ? "new" : filters.sort === "oldest" ? "old" : "";
      return (await import("../sources/openlibrary")).browseBooks(
        query,
        page,
        { ...filters, subject: "Periodicals", sort },
        false,
        signal,
        s.searchBy === "creator" ? "author" : s.searchBy,
      );
    }
    if (source && source !== "archive") return { items: [] };
  }
  if (space === "books" && s.shelf)
    return (await import("../sources/archiveBooks")).browseArchiveBooks(
      s.shelf,
      query,
      page,
      filters,
      signal,
      s.searchBy,
    );
  if (space === "books")
    return (await import("../sources/openlibrary")).browseBooks(
      query,
      page,
      filters,
      filters.archive === "1",
      signal,
      s.searchBy,
    );
  if (s.anime) {
    const mal = keys.mal && (await import("../sources/mal"));
    if (mal && keys.mal && mal.malCanBrowse(space, query, filters)) {
      try {
        const result = await mal.browseMal(space, query, page, filters, keys.mal, signal);
        if (result.items.length || page > 1) return result;
      } catch (error) {
        if (signal.aborted) throw error;
        if (error instanceof ApiLimitError)
          notify("Using AniList instead of MyAnimeList. " + error.message);
        // AniList answers the same selection without the client ID.
      }
    }
    return (await import("../sources/anilist")).browseAnilist(space, query, page, filters, signal);
  }
  if (keys.tmdb) {
    try {
      const { browseTmdb } = await import("../sources/tmdb");
      return await browseTmdb(space, query, page, { ...filters, region }, keys.tmdb, signal);
    } catch (error) {
      // OMDb can still answer a search while TMDB is unavailable.
      if (!query || !keys.omdb || signal.aborted) throw error;
    }
  }
  if (query && keys.omdb)
    return (await import("../sources/omdb")).searchOmdb(
      space,
      query,
      page,
      filters,
      keys.omdb,
      signal,
    );
  if (space === "series")
    return (await import("../sources/tvmaze")).browseTvmaze(query, page, filters, signal);
  // Cinemeta filters by genre itself; years and order apply to each page here.
  const result = await (
    await import("../sources/cinemeta")
  ).browseCinemeta(query, page, filters, signal);
  return { ...result, items: filterTitles(result.items, filters) };
}

export function searchModes(s: Omit<TitleSelection, "filters">, keys: Keys) {
  if (s.shelf)
    return [
      ["", "All"],
      ["title", "Title"],
      ["creator", "Creator"],
    ];
  if (s.anime || s.manga)
    return [
      ["", "Title"],
      ["characters", "Characters"],
      ["staff", "Staff"],
    ];
  if (s.space === "books")
    return [
      ["", "All"],
      ["title", "Title"],
      ["author", "Author"],
      ["subject", "Subject"],
      ["isbn", "ISBN"],
    ];
  if (!keys.tmdb && s.space === "movies") return [];
  // TVmaze can search people even when OMDb handles series titles.
  return [
    ["", "Title"],
    ["people", "People"],
  ];
}
