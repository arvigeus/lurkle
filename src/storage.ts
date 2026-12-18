// Everything Lurkle keeps lives in this browser, in one IndexedDB database. Each
// concern has its own key, so saving favorites never rewrites the settings.
import { clear, createStore, getMany, set, setMany } from "idb-keyval";
import * as v from "valibot";
import * as schema from "./schemas";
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

export const clearAll = () => clear(db);

export type { Stored };
