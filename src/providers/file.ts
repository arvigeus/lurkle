// Hosted lists and backups use the same human-readable provider entries.
import * as v from "valibot";
import { CatalogFile, Concert, librarySections, PeriodicalIndex } from "../schemas";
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

// Catalog providers supply a subscription index, not a title URL template.
const CatalogProvider = v.object({
  space: v.literal(PROVIDER_SPACE_LABEL.periodicals),
  mode: v.literal("Catalog"),
  name: v.pipe(v.string(), v.trim(), v.nonEmpty()),
  url: CatalogFile,
});

const sections = {
  ...librarySections,
  periodicals: v.optional(v.union([PeriodicalIndex, v.array(CatalogFile), CatalogFile])),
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
    periodicals,
    games,
    links,
    favorites = [],
    concerts = [],
  } = Array.isArray(file.output) ? { providers: file.output } : file.output;
  if (
    !periodicals?.length &&
    !rows.length &&
    !games?.length &&
    !links?.length &&
    !favorites.length &&
    !concerts.length
  )
    throw new ServiceError("The file has no providers or library entries.");
  const providers: Provider[] = [];
  const catalogs: { name?: string; url: string }[] = [];
  for (const [index, row] of rows.entries()) {
    const catalog = v.safeParse(CatalogProvider, row);
    if (catalog.success) {
      catalogs.push(catalog.output);
      continue;
    }
    const entry = v.safeParse(ProviderEntry, row);
    if (!entry.success)
      throw new ServiceError(
        `Provider ${index + 1} needs a known space and mode, a name and a valid URL.`,
      );
    providers.push(entry.output);
  }
  // Older subscriptions used bare index paths under periodicals.
  for (const value of typeof periodicals === "string" ? [periodicals] : (periodicals ?? []))
    if (typeof value === "string") catalogs.push({ url: value });
  return {
    providers,
    games,
    links,
    favorites: [...favorites, ...concerts],
    periodicals:
      Array.isArray(periodicals) && periodicals.every((row) => typeof row !== "string")
        ? periodicals
        : undefined,
    catalogs,
  };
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
