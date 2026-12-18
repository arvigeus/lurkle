// A private backup of everything Lurkle keeps in this browser, for moving to
// another browser. API keys go in only when the person asks for them.
import * as v from "valibot";
import { ServiceError } from "../lib/http";
import * as schema from "../schemas";
import type { Stored } from "../storage";

const FORMAT = "lurkle.backup";
const VERSION = 1;
const MAX_SIZE = 20_000_000;

const Backup = v.object({
  format: v.literal(FORMAT),
  version: v.literal(VERSION),
  settings: schema.Settings,
  providers: v.array(schema.Provider),
  providerList: v.nullable(schema.ProviderList),
  favorites: v.array(schema.Favorite),
  links: v.array(schema.TitleLink),
});

export function encodeBackup(data: Stored, includeKeys: boolean): string {
  const { remembered: _remembered, ...kept } = data;
  return (
    JSON.stringify(
      {
        format: FORMAT,
        version: VERSION,
        exported: new Date().toISOString(),
        ...kept,
        settings: { ...data.settings, keys: includeKeys ? data.settings.keys : {} },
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
export function readBackup(text: string, current: Stored): Stored {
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
  const backup = parsed.output;
  const keys = Object.keys(backup.settings.keys).length
    ? backup.settings.keys
    : current.settings.keys;
  return {
    settings: { ...backup.settings, keys },
    providers: backup.providers,
    providerList: backup.providerList,
    favorites: backup.favorites,
    links: backup.links,
    remembered: current.remembered,
  };
}
