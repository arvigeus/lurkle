import type { Entry } from "../games/library";
import * as v from "valibot";
import { ServiceError } from "../lib/http";
import { secure } from "../lib/url";
import { backupHeader, ProviderEntry, providerEntry } from "../providers/file";
import { combineProviders } from "../providers/provider";
import * as schema from "../schemas";
import { DEFAULT_AMBIENT_PINS } from "../playback/ambientSelection";
import type { Stored } from "../storage";

const MAX_SIZE = 20_000_000;

export const SECTION_LABEL = {
  keys: "API keys",
  playlist: "Music playlist",
  ambientPins: "Ambient sounds",
  providers: "Playback providers",
  providerListUrl: "Provider list URL",
  favorites: "Favorites",
  links: "Title links",
  games: "Game favorites and web links",
} as const;
export type BackupSection = keyof typeof SECTION_LABEL;
export const SECTIONS = Object.keys(SECTION_LABEL) as BackupSection[];

const Backup = v.object({
  format: v.literal(backupHeader.format),
  version: v.literal(backupHeader.version),
  keys: v.optional(schema.Keys),
  playlist: v.optional(v.string()),
  ambientPins: v.optional(schema.AmbientPins),
  providers: v.optional(v.array(ProviderEntry)),
  providerListUrl: v.optional(
    v.nullable(
      v.pipe(
        v.string(),
        v.check((url) => !!secure(url)),
      ),
    ),
  ),
  favorites: v.optional(v.array(schema.Favorite)),
  links: v.optional(v.array(schema.TitleLink)),
  games: v.optional(schema.GameBookmarks),
});

type Library = Pick<Stored, "settings" | "providers" | "providerList" | "favorites" | "links"> & {
  games?: Entry[];
};

export function encodeBackup(data: Library, sections: readonly BackupSection[] = SECTIONS): string {
  if (!sections.length) throw new ServiceError("Choose at least one section.");
  const values = {
    keys: data.settings.keys,
    playlist: data.settings.playlist,
    ambientPins: data.settings.ambientPins ?? DEFAULT_AMBIENT_PINS,
    providers: data.providers.map(providerEntry),
    providerListUrl: data.providerList?.url ?? null,
    favorites: data.favorites,
    links: data.links,
    // Valibot strips all fields outside the bookmark schema, including ROM files.
    games: sections.includes("games")
      ? v.parse(
          schema.GameBookmarks,
          (data.games ?? []).filter((g) => g.favorite || g.url),
        )
      : undefined,
  };
  return (
    JSON.stringify(
      {
        ...backupHeader,
        exported: new Date().toISOString(),
        ...Object.fromEntries(sections.map((key) => [key, values[key]])),
      },
      null,
      2,
    ) + "\n"
  );
}

/** Only write included sections. Empty values clear a section, omission preserves it. */
export function readBackup(text: string, current: Pick<Library, "settings" | "providerList">) {
  if (text.length > MAX_SIZE) throw new ServiceError("The backup is larger than 20 MB.");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ServiceError("This isn’t a JSON file.");
  }
  const parsed = v.safeParse(Backup, data);
  if (!parsed.success)
    throw new ServiceError("This backup is damaged or from another version of Lurkle.");
  const sections = SECTIONS.filter((key) => parsed.output[key] !== undefined);
  if (!sections.length) throw new ServiceError("The backup contains no recognized sections.");
  const {
    keys,
    playlist,
    ambientPins,
    providers,
    providerListUrl: url,
    favorites,
    links,
  } = parsed.output;
  const changes: { -readonly [K in keyof Library]?: Library[K] } = {};
  if (keys !== undefined || playlist !== undefined || ambientPins !== undefined)
    changes.settings = {
      ...current.settings,
      keys: keys ?? current.settings.keys,
      playlist: playlist ?? current.settings.playlist,
      ...(ambientPins !== undefined ? { ambientPins } : {}),
    };
  if (providers) changes.providers = combineProviders(providers);
  if (url !== undefined && url !== (current.providerList?.url ?? null))
    changes.providerList = url === null ? null : { url, providers: [], updated: 0, checked: 0 };
  if (favorites) changes.favorites = favorites;
  if (links) changes.links = links;
  if (parsed.output.games) changes.games = parsed.output.games;
  return { sections, changes };
}
