import { serviceFetch } from "../lib/cooldown";
import { createSignal } from "solid-js";
import { joinInfo } from "../lib/text";
import { secure } from "../lib/url";
import { systems, type System } from "./systems";
export { systems, identifySystem, type System } from "./systems";
export type Game = {
  id: string;
  title: string;
  system: string;
  art?: string;
  icon?: string;
  description?: string;
  crc?: string;
  region?: string;
  language?: string;
  serial?: string;
  file?: File | { name: string; buffer: ArrayBuffer };
  url?: string;
};
export async function fingerprint(file: Blob, system?: System) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  // iNES and NES 2.0 headers can vary between dumps of the same cartridge.
  const header =
    system?.core === "nes" &&
    bytes.length > 16 &&
    new DataView(bytes.buffer).getUint32(0) === 0x4e45531a;
  const digest = await crypto.subtle.digest("SHA-1", header ? bytes.subarray(16) : bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function platform(system: System) {
  if (!system.catalog) throw new Error("No catalog for " + system.name);
  return encodeURIComponent(system.catalog);
}
export function parseCatalog(text: string, system: System) {
  const games = new Map<string, Game>();
  // Pair the headerless hash with the playable release's CRC for metadata.
  const payloads = new Map<string, string>();
  if (system.core === "nes") {
    for (const row of text.matchAll(/rom \( name "(.+)\.unh" .*?sha1 ([a-f0-9]{40})/gi))
      payloads.set(row[1], row[2].toLowerCase());
  }
  for (const block of text.split(/^game \(/m).slice(1)) {
    const nesName =
      system.core === "nes" ? block.match(/rom \( name "(.+)\.nes"/i)?.[1] : undefined;
    if (system.core === "nes" && !nesName) continue;
    const title = block.match(/^\s*name "(.+)"\s*$/m)?.[1];
    const id =
      (nesName && payloads.get(nesName)) ??
      block.match(/\bsha1 ([a-f0-9]{40})\b/i)?.[1].toLowerCase();
    if (!title || !id) continue;
    games.set(id, {
      title,
      id,
      system: system.name,
      crc: block.match(/\bcrc ([a-f0-9]{8})\b/i)?.[1].toUpperCase(),
      region: block.match(/^\s*region "(.+)"$/m)?.[1],
      language: block.match(/^\s*language "(.+)"$/m)?.[1],
      serial: block.match(/^\s*serial "(.+)"$/m)?.[1],
      art: thumbnail(system.name, title, "Boxarts"),
    });
  }
  return games;
}
// Reuse parsed metadata when switching spaces. A reload refreshes the catalogs.
const catalogs = new Map<string, Map<string, Game>>();
export async function loadCatalog(system: System) {
  const cached = catalogs.get(system.name);
  if (cached) return cached;
  const result = await serviceFetch(
    "https://raw.githubusercontent.com/libretro/libretro-database/master/metadat/no-intro/" +
      platform(system) +
      ".dat",
    { signal: AbortSignal.timeout(20000) },
  );
  if (!result.ok) throw new Error("Catalog unavailable");
  const games = parseCatalog(await result.text(), system);
  if (!games.size) throw new Error("Empty catalog");
  catalogs.set(system.name, games);
  return games;
}

export function thumbnail(
  system: string,
  title: string,
  kind: "Boxarts" | "Titles" | "Snaps" | "Logos",
) {
  const repo = systems.find((s) => s.name === system)?.catalog?.replaceAll(" ", "_");
  if (!repo) return "";
  const filename = encodeURIComponent(title.replace(/[&*/:`<>?\\|"]/g, "_"));
  return (
    "https://raw.githubusercontent.com/libretro-thumbnails/" +
    repo +
    "/master/Named_" +
    kind +
    "/" +
    filename +
    ".png"
  );
}

const fields = [
  "genre",
  "developer",
  "publisher",
  "releaseyear",
  "releasemonth",
  "maxusers",
] as const;
type Field = (typeof fields)[number];
export type Details = Partial<Record<Field, string>>;

// These files use the ROM CRC, not the display name or the SHA-1.
export function parseField(text: string, field: Field) {
  const matches = new Map<string, string>();
  const line = new RegExp(
    "^\\s*" + (field === "maxusers" ? "users" : field) + '\\s+"?([^"\\r\\n]+)"?\\s*$',
    "m",
  );
  for (const block of text.split(/^game \(/m).slice(1)) {
    const value = block.match(line)?.[1];
    if (value)
      for (const match of block.matchAll(/\bcrc ([a-f0-9]{8})\b/gi))
        matches.set(match[1].toUpperCase(), value);
  }
  return matches;
}
const indexes = new Map<string, Promise<Map<string, string>>>();
// Browsing a game page loads indexes for its entire console. Cards can
// read those indexes without initiating a metadata request.
type Indexes = Partial<Record<Field, Map<string, string>>>;
const [loaded, setLoaded] = createSignal(new Map<string, Indexes>());
function detailsFor(index: Indexes, crc: string) {
  const details: Details = {};
  for (const field of fields) details[field] = index[field]?.get(crc);
  return details;
}

export function gameHoverText(game: Game) {
  const index = game.crc && loaded().get(game.system);
  const info = index && game.crc ? detailsFor(index, game.crc) : {};
  const site = secure(game.url);
  return [
    game.title,
    joinInfo(game.system, info.releaseyear, info.genre),
    joinInfo(game.region, game.language),
    info.maxusers && info.maxusers + (info.maxusers === "1" ? " player" : " players"),
    info.developer && "Developer: " + info.developer,
    info.publisher && "Publisher: " + info.publisher,
    game.serial && "Serial: " + game.serial,
    game.description,
    game.file?.name,
    site && new URL(site).hostname,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function loadDetails(system: System, crc: string) {
  const cached = loaded().get(system.name);
  if (cached && fields.every((field) => cached[field])) return detailsFor(cached, crc);
  const resolved: Indexes = {};
  await Promise.all(
    fields.map(async (field) => {
      const url =
        "https://raw.githubusercontent.com/libretro/libretro-database/master/metadat/" +
        field +
        "/" +
        platform(system) +
        ".dat";
      let index = indexes.get(url);
      if (!index) {
        index = serviceFetch(url, { signal: AbortSignal.timeout(8000) })
          .then(async (response) => {
            if (!response.ok) throw new Error("Unavailable game metadata");
            return parseField(await response.text(), field);
          })
          .catch(() => {
            indexes.delete(url);
            return new Map<string, string>();
          });
        indexes.set(url, index);
      }
      const entries = await index;
      if (entries.size) resolved[field] = entries;
    }),
  );
  setLoaded((old) => new Map(old).set(system.name, resolved));
  return detailsFor(resolved, crc);
}
