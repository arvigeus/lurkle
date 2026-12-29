// Hosted lists and backups use the same human-readable provider entries.
import * as v from "valibot";
import { Concert, librarySections } from "../schemas";
import { ServiceError } from "../lib/http";
import {
  validProvider,
  MODE_LABEL,
  PROVIDER_SPACE_LABEL,
  PROVIDER_SPACES,
  PROVIDER_MODES,
  type Provider,
} from "./provider";

const FORMAT = "lurkle.providers";
const VERSION = 1;
export const MAX_FILE_SIZE = 1_000_000;

const byLabel = <K extends string>(keys: readonly K[], labels: Record<K, string>) =>
  new Map(keys.map((key) => [labels[key], key]));
const spaceByLabel = byLabel(PROVIDER_SPACES, PROVIDER_SPACE_LABEL);
const modeByLabel = byLabel(PROVIDER_MODES, MODE_LABEL);

export const ProviderEntry = v.pipe(
  v.object({
    space: v.pipe(
      v.picklist([...spaceByLabel.keys()]),
      v.transform((label) => spaceByLabel.get(label) ?? "movies"),
    ),
    name: v.pipe(v.string(), v.trim(), v.nonEmpty()),
    mode: v.pipe(
      v.optional(v.picklist([...modeByLabel.keys()]), MODE_LABEL.link),
      v.transform((label) => modeByLabel.get(label) ?? "link"),
    ),
    embed: v.optional(v.boolean()),
    sandbox: v.optional(v.boolean()),
    platforms: v.optional(v.array(v.string())),
    url: v.pipe(v.string(), v.trim()),
  }),
  v.check((p) => !p.embed || p.mode === "link" || p.mode === "embed"),
  // Keep one playback mode internally so Settings and subscribed lists behave alike.
  v.transform(({ embed, ...p }): Provider => ({
    ...p,
    mode: embed === true ? "embed" : embed === false && p.mode === "embed" ? "link" : p.mode,
  })),
  v.check(validProvider),
);

export const backupHeader = { format: "lurkle.backup", version: 2 } as const;

const sections = {
  ...librarySections,
  concerts: v.optional(v.array(Concert)),
  providers: v.optional(v.array(v.unknown()), []),
};
const ProviderFile = v.union([
  v.object({
    format: v.literal(backupHeader.format),
    version: v.literal(backupHeader.version),
    ...sections,
  }),
  v.array(v.unknown()),
  v.object({
    format: v.optional(v.literal(FORMAT)),
    version: v.optional(v.literal(VERSION)),
    ...sections,
  }),
]);

/** Read a provider file. Throws an error that names what is wrong. */
export function readProviders(text: string): Provider[] {
  return readList(text).providers;
}
export function readList(text: string) {
  if (text.length > MAX_FILE_SIZE) throw new ServiceError("The provider file is larger than 1 MB.");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ServiceError("This isn’t a JSON file.");
  }
  const file = v.safeParse(ProviderFile, data);
  if (!file.success)
    throw new ServiceError("This isn’t a Lurkle provider file of a known version.");
  const {
    providers: rows,
    games,
    links,
    favorites = [],
    concerts = [],
  } = Array.isArray(file.output) ? { providers: file.output } : file.output;
  if (!rows.length && !games?.length && !links?.length && !favorites.length && !concerts.length)
    throw new ServiceError("The file has no providers or library entries.");
  const providers = rows.map((row, index) => {
    const entry = v.safeParse(ProviderEntry, row);
    if (!entry.success)
      throw new ServiceError(
        `Provider ${index + 1} needs a known space and mode, a name and an HTTPS URL template.`,
      );
    return entry.output;
  });
  return { providers, games, links, favorites: [...favorites, ...concerts] };
}

export function providerEntry(p: Provider) {
  return {
    space: PROVIDER_SPACE_LABEL[p.space],
    name: p.name,
    mode: MODE_LABEL[p.mode === "embed" ? "link" : p.mode],
    ...(p.mode === "embed" ? { embed: true, sandbox: p.sandbox } : {}),
    ...(p.platforms ? { platforms: p.platforms } : {}),
    url: p.url,
  };
}
