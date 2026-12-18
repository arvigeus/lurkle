// The provider file format, `lurkle.providers` version 1. Export writes it; Import
// and provider lists read it, or a bare array of providers. docs/providers.md
// describes it for people who write lists by hand.
import * as v from "valibot";
import { ServiceError } from "../lib/http";
import {
  isValidTemplate,
  MODE_LABEL,
  PROVIDER_SPACE_LABEL,
  PROVIDER_SPACES,
  type Provider,
} from "./provider";

const FORMAT = "lurkle.providers";
const VERSION = 1;
export const MAX_FILE_SIZE = 1_000_000;

const byLabel = <K extends string>(keys: readonly K[], labels: Record<K, string>) =>
  new Map(keys.map((key) => [labels[key], key]));
const spaceByLabel = byLabel(PROVIDER_SPACES, PROVIDER_SPACE_LABEL);
const modeByLabel = byLabel(["link", "stream"], MODE_LABEL);

const Entry = v.object({
  space: v.pipe(
    v.picklist([...spaceByLabel.keys()]),
    v.transform((label) => spaceByLabel.get(label) ?? "movies"),
  ),
  name: v.pipe(v.string(), v.trim(), v.nonEmpty()),
  mode: v.pipe(
    v.optional(v.picklist([...modeByLabel.keys()]), MODE_LABEL.link),
    v.transform((label) => modeByLabel.get(label) ?? "link"),
  ),
  url: v.pipe(v.string(), v.trim(), v.check(isValidTemplate)),
});

const ProviderFile = v.union([
  v.array(v.unknown()),
  v.object({
    format: v.optional(v.literal(FORMAT)),
    version: v.optional(v.literal(VERSION)),
    providers: v.array(v.unknown()),
  }),
]);

/** Read a provider file. Throws an error that names what is wrong. */
export function readProviders(text: string): Provider[] {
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
  const rows = Array.isArray(file.output) ? file.output : file.output.providers;
  if (!rows.length) throw new ServiceError("The file has no providers.");
  return rows.map((row, index) => {
    const entry = v.safeParse(Entry, row);
    if (!entry.success)
      throw new ServiceError(
        `Provider ${index + 1} needs a known space and mode, a name and an HTTPS URL template.`,
      );
    return entry.output;
  });
}

/** The file Export writes. */
export function encodeProviders(providers: readonly Provider[]): string {
  return (
    JSON.stringify(
      {
        format: FORMAT,
        version: VERSION,
        providers: providers.map((p) => ({
          space: PROVIDER_SPACE_LABEL[p.space],
          name: p.name,
          mode: MODE_LABEL[p.mode],
          url: p.url,
        })),
      },
      null,
      2,
    ) + "\n"
  );
}
