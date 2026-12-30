// Everything Lurkle keeps lives in this browser, in one IndexedDB database. Each
// concern has its own key, so saving favorites never rewrites the settings.
import { get, del, clear, createStore, getMany, set, setMany } from "idb-keyval";
import * as v from "valibot";
import * as schema from "./schemas";
import { itemKey, type Title, type Chapter, type Episode, type Performance } from "./media";
import { DEFAULT_SETTINGS } from "./settings/services";

const db = createStore("lurkle", "data");

const STORED = {
  settings: schema.Settings,
  providers: v.array(schema.Provider),
  providerList: v.nullable(schema.ProviderList),
  favorites: v.array(schema.Favorite),
  links: v.array(schema.TitleLink),
  remembered: schema.Remembered,
} as const;

type Stored = { [K in keyof typeof STORED]: v.InferOutput<(typeof STORED)[K]> };
export type StoredKey = keyof Stored;

export const EMPTY: Stored = {
  settings: DEFAULT_SETTINGS,
  providers: [],
  providerList: null,
  favorites: [],
  links: [],
  remembered: {},
};

export interface Restored {
  data: Stored;
  /** What went wrong, for a notice. Empty when everything loaded. */
  problem?: string;
}

/** Waiting longer than this for storage would hold up the first screen. */
const RESTORE_TIMEOUT = 2500;

/** Read everything saved, replacing values that are missing or unreadable. */
export async function restore(): Promise<Restored> {
  const keys = [
    "settings",
    "providers",
    "providerList",
    "favorites",
    "links",
    "remembered",
  ] as const satisfies StoredKey[];
  let values: unknown[];
  try {
    values = await Promise.race([
      getMany(keys, db),
      new Promise<never>((_, reject) => setTimeout(reject, RESTORE_TIMEOUT)),
    ]);
  } catch {
    return {
      data: EMPTY,
      problem: "Browser storage is unavailable. Settings and favorites won’t be kept.",
    };
  }
  let damaged = false;
  function read<S extends v.GenericSchema>(
    schema: S,
    value: unknown,
    fallback: v.InferOutput<S>,
  ): v.InferOutput<S> {
    if (value === undefined) return fallback;
    const result = v.safeParse(schema, value);
    if (!result.success) damaged = true;
    return result.success ? result.output : fallback;
  }
  const [settings, providers, providerList, favorites, links, remembered] = values;
  const data: Stored = {
    settings: read(STORED.settings, settings, EMPTY.settings),
    providers: read(STORED.providers, providers, EMPTY.providers),
    providerList: read(STORED.providerList, providerList, EMPTY.providerList),
    // Checked one by one: a single unreadable favorite doesn't cost the others.
    favorites: read(v.array(v.unknown()), favorites, []).flatMap((item) => {
      const result = v.safeParse(schema.Favorite, item);
      if (!result.success) damaged = true;
      return result.success ? [result.output] : [];
    }),
    links: read(STORED.links, links, EMPTY.links),
    remembered: read(STORED.remembered, remembered, EMPTY.remembered),
  };
  return {
    data,
    problem: damaged ? "Some saved data couldn’t be read and was reset." : undefined,
  };
}

/** Save one value. The value must be plain data, not a store proxy. */
export function save<K extends StoredKey>(key: K, value: Stored[K]): Promise<void> {
  return set(key, value, db);
}

/** Save several values in one transaction, so they change together. */
export function saveAll(values: Partial<Stored>): Promise<void> {
  return setMany(Object.entries(values), db);
}

// A player being unmounted after Clear all must not recreate its bookmark.
let generation = 0;
export interface SeriesPosition {
  season: number;
  episode: number;
}
export function seriesBookmark(title: Title) {
  const opened = generation;
  const key = "watch/" + itemKey(title);
  return {
    async read() {
      const saved = await get<SeriesPosition>(key, db).catch(() => undefined);
      if (
        saved &&
        Number.isSafeInteger(saved.season) &&
        saved.season > 0 &&
        Number.isSafeInteger(saved.episode) &&
        saved.episode > 0
      )
        return saved;
    },
    save(position: SeriesPosition) {
      return opened === generation ? set(key, position, db) : Promise.resolve();
    },
  };
}

export interface ReadingPosition {
  edition: string;
  volume: string;
  chapter?: string;
  archiveId?: string;
  rtl?: boolean;
  page: number;
}
export function readingBookmark(key: string) {
  const opened = generation;
  const prefix = "reading/" + key + "/";
  return {
    last: () => get<string>(prefix + "last", db).catch(() => undefined),
    read: (kind: "scan" | "text" | "manga" | "release") =>
      get<ReadingPosition>(prefix + kind, db).catch(() => undefined),
    save: (kind: "scan" | "text" | "manga" | "release", position: ReadingPosition) =>
      opened === generation
        ? setMany(
            [
              [prefix + "last", kind],
              [prefix + kind, position],
            ],
            db,
          )
        : Promise.resolve(),
  };
}
type BookPosition = { chapter: string; seconds: number };
export function bookPosition(bookId: string) {
  return get<BookPosition>("audiobook/" + bookId, db).catch(() => undefined);
}
export function audioBookmark(track: Episode | Chapter | Performance) {
  const key = track.kind === "chapter" ? "audiobook/" + track.bookId : track.kind + "/" + track.id;
  const opened = generation;
  return {
    async read() {
      if (track.kind !== "chapter") return get<number>(key, db).catch(() => undefined);
      const saved = await bookPosition(track.bookId);
      return saved?.chapter === track.id ? saved.seconds : undefined;
    },
    save(seconds: number) {
      if (opened !== generation || !Number.isFinite(seconds)) return;
      const value =
        track.kind === "chapter"
          ? { chapter: track.id, seconds: Math.floor(seconds) }
          : Math.floor(seconds);
      void set(key, value, db).catch(() => {});
    },
    finish() {
      if (opened !== generation) return;
      void (
        track.kind === "chapter" && track.nextId
          ? set(key, { chapter: track.nextId, seconds: 0 }, db)
          : del(key, db)
      ).catch(() => {});
    },
  };
}
export const clearAll = () => {
  generation++;
  return clear(db);
};

export type { Stored };
