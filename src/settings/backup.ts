// Providers have a separate export. Device preferences stay in the browser.
import * as v from "valibot";
import { ServiceError } from "../lib/http";
import { secure } from "../lib/url";
import * as schema from "../schemas";
import type { Stored } from "../storage";

const FORMAT = "lurkle.backup";
const VERSION = 1;
const MAX_SIZE = 20_000_000;

const Backup = v.object({
  format: v.literal(FORMAT),
  version: v.literal(VERSION),
  keys: v.optional(schema.Keys),
  playlist: v.string(),
  providerListUrl: v.optional(
    v.pipe(
      v.string(),
      v.check((url) => !!secure(url)),
    ),
  ),
  favorites: v.array(schema.Favorite),
  links: v.array(schema.TitleLink),
});

type Library = Pick<Stored, "settings" | "providerList" | "favorites" | "links">;

export function encodeBackup(data: Library, includeKeys: boolean): string {
  return (
    JSON.stringify(
      {
        format: FORMAT,
        version: VERSION,
        exported: new Date().toISOString(),
        keys: includeKeys ? data.settings.keys : undefined,
        playlist: data.settings.playlist,
        providerListUrl: data.providerList?.url,
        favorites: data.favorites,
        links: data.links,
      },
      null,
      2,
    ) + "\n"
  );
}

/**
 * Read a backup. A backup without keys keeps the keys already saved here.
 * Throws an error that says what is wrong.
 */
export function readBackup(text: string, current: Library): Library {
  if (text.length > MAX_SIZE) throw new ServiceError("The backup is larger than 20 MB.");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ServiceError("This isn’t a JSON file.");
  }
  const parsed = v.safeParse(Backup, data);
  if (!parsed.success) {
    const format =
      typeof data === "object" && data !== null && "format" in data ? data.format : undefined;
    throw new ServiceError(
      format === FORMAT
        ? "This backup is damaged or from another version of Lurkle."
        : "This isn’t a Lurkle backup. Provider files go under Providers → Import.",
    );
  }
  const { keys, playlist, providerListUrl, favorites, links } = parsed.output;
  return {
    settings: {
      ...current.settings,
      playlist,
      keys: keys && Object.keys(keys).length ? keys : current.settings.keys,
    },
    // Keep the local cache for an unchanged subscription. A new one starts stale.
    providerList:
      providerListUrl && providerListUrl !== current.providerList?.url
        ? { url: providerListUrl, providers: [], updated: 0, checked: 0 }
        : current.providerList,
    favorites,
    links,
  };
}
