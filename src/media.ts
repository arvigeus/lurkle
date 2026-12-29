// Media items as the app understands them, whichever catalog they came from.
import type { BroadcastSpace } from "./spaces";

/**
 * Where a movie or series comes from. Numeric IDs overlap between catalogs, so
 * the source is part of every title's identity.
 */
export type TitleRef =
  | { source: "tmdb"; id: number }
  | { source: "imdb"; id: string }
  | { source: "tvmaze"; id: number }
  | { source: "anime"; id: number };

/** IDs that other services share, which providers fill into their templates. */
export interface ExternalIds {
  imdbId?: string;
  tmdbId?: number;
  malId?: number;
  anilistId?: number;
}

export interface Title extends ExternalIds {
  kind: "title";
  space: "movies" | "series";
  ref: TitleRef;
  name: string;
  year?: string;
  art?: string;
  backdrop?: string;
  overview?: string;
  genres?: string[];
  /** Out of 10, in the catalog's own scale. */
  rating?: number;
  votes?: number;
  popularity?: number;
  countries?: string[];
  episodeCount?: number;
  /** The catalog's page for this title. */
  link?: string;
}

export interface Book {
  kind: "book";
  space: "books";
  /** Open Library work, AniList manga or shelf-prefixed Internet Archive identifier. */
  id: string;
  name: string;
  author?: string;
  authorKey?: string;
  romaji?: string;
  year?: string;
  language?: string;
  isbn?: string;
  archiveId?: string;
  gutenbergId?: string;
  standardEbooksId?: string;
  art?: string;
  link?: string;
  /** Internet Archive reader for a public scan. */
  reader?: string;
}

export interface Track {
  kind: "track";
  space: "music";
  videoId: string;
  name: string;
  artist?: string;
  album?: string;
  durationMs?: number;
  art?: string;
}

export interface Podcast {
  kind: "podcast";
  space: "music";
  id: string;
  name: string;
  artist?: string;
  art?: string;
  link?: string;
}
export interface Episode extends Omit<Track, "kind" | "videoId"> {
  kind: "episode";
  id: string;
  url: string;
}
export interface Chapter extends Omit<Episode, "kind" | "space"> {
  kind: "chapter";
  space: "books";
  bookId: string;
  nextId?: string;
}
export interface Concert {
  kind: "concert";
  space: "music";
  id: string;
  name: string;
  artist?: string;
  parts: { name: string; url: string }[];
}
export interface Performance extends Omit<Episode, "kind" | "url"> {
  kind: "performance";
  videoId?: string;
  url?: string;
  video?: boolean;
}
export type Playable = Track | Episode | Chapter | Performance;
export interface Recording {
  source: "freesound" | "commons";
  id: number;
  name: string;
  artist: string;
  license: string;
  url: string;
  duration: number;
}
export const recordingKey = (clip: Recording) => clip.source + "/" + clip.id;
export interface Mix {
  online?: (Recording & { level: number })[];
  kind: "mix";
  space: "radio";
  name: string;
  levels: number[];
}

export type MusicCollectionType = "artists" | "albums" | "playlists";

export interface MusicCollection {
  kind: "collection";
  space: "music";
  type: MusicCollectionType;
  id: string;
  name: string;
  meta?: string;
  art?: string;
}

export interface Stream {
  /** iptv-org regional or language feed for XMLTV. */
  feed?: string;
  url: string;
  /** Quality, codec or feed, for the stream picker. */
  label: string;
  hls?: boolean;
}

/** A radio station or television channel with one or more streams. */
export interface Broadcast {
  kind: "broadcast";
  space: BroadcastSpace;
  id: string;
  name: string;
  /** ISO 3166-1 code, shown as a flag. */
  country?: string;
  /** Languages, genres or categories, for the row's second line. */
  details: string;
  art?: string;
  link?: string;
  streams: Stream[];
}

export type Item = Title | Book | Playable | Concert | Podcast | Mix | MusicCollection | Broadcast;
/** Items that can be favorites. Collections open in place instead. */
export type Saveable = Exclude<Item, MusicCollection | Chapter | Performance>;

/** Path segment of a title page, such as tmdb-603 or tt0133093. */
export function titleSlug(ref: TitleRef): string {
  switch (ref.source) {
    case "tmdb":
      return "tmdb-" + ref.id;
    case "anime":
      return "anime-" + ref.id;
    case "imdb":
      return ref.id;
    case "tvmaze":
      return String(ref.id);
  }
}

/** The title reference in a path segment, or undefined when it names none. */
export function parseTitleSlug(slug: string, space: "movies" | "series"): TitleRef | undefined {
  const number = (text: string) => {
    const n = Number(text);
    return Number.isSafeInteger(n) && n > 0 ? n : undefined;
  };
  const tmdb = number(/^tmdb-(\d+)$/.exec(slug)?.[1] ?? "");
  if (tmdb) return { source: "tmdb", id: tmdb };
  const anime = number(/^anime-(\d+)$/.exec(slug)?.[1] ?? "");
  if (anime) return { source: "anime", id: anime };
  if (/^tt\d+$/.test(slug)) return { source: "imdb", id: slug };
  const tvmaze = space === "series" && /^\d+$/.test(slug) ? number(slug) : undefined;
  if (tvmaze) return { source: "tvmaze", id: tvmaze };
}

export const isAnime = (title: Title) => title.ref.source === "anime";

/** Address of an item's page, for the items that have one. */
export function itemPath(item: Title | Book): string {
  return "/" + item.space + "/" + (item.kind === "book" ? item.id : titleSlug(item.ref));
}

/** Stable identity of an item across catalogs and visits. */
export function itemKey(item: Item): string {
  switch (item.kind) {
    case "title":
      return item.space + "/" + titleSlug(item.ref);
    case "book":
      return "books/" + item.id;
    case "mix":
      return (
        "radio/mix/" +
        item.levels.join("-") +
        (item.online ?? [])
          .map((x) => "/" + recordingKey(x) + "/" + x.level)
          .sort()
          .join("")
      );
    case "chapter":
      return "books/" + item.bookId + "/" + item.id;
    case "performance":
    case "concert":
    case "episode":
    case "podcast":
      return "music/" + item.kind + "/" + item.id;
    case "track":
      return "music/" + item.videoId;
    case "collection":
      return "music/" + item.type + "/" + item.id;
    case "broadcast":
      return item.space + "/" + item.id;
  }
}
