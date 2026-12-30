import { serviceFetch } from "../lib/cooldown";
import { ServiceError } from "../lib/http";
import { isRomM, resolveTemplate, type Provider } from "../providers/provider";
import type { Game } from "./catalog";
import { systems } from "./systems";

export function gameProviders(providers: Provider[], system: string) {
  return providers.filter(
    (p) => p.space === "games" && (!p.platforms || p.platforms.includes(system)),
  );
}

export function gameAddress(provider: Provider, game: Game, igdbUrl?: string, year?: string) {
  if (isRomM(provider.mode)) return new URL(provider.url).href.replace(/\/+$/, "");
  // Strip trailing dump tags and restore articles moved for catalog sorting.
  const cleanTitle = (
    game.title.trim().replace(/(?:\s+(?:\([^()]*\)|\[[^\]]*\]))+$/u, "") || game.title
  ).replace(/^(.+?), (The|An|A)(?= - |$)/i, "$2 $1");
  const slug = cleanTitle
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
  const igdbSlug = igdbUrl?.match(/^https:\/\/www\.igdb\.com\/games\/([a-z0-9_-]+)\/?$/i)?.[1];
  return resolveTemplate(provider.url, {
    year: year && /^\d{4}$/.test(year) ? year : game.title.match(/\(((?:19|20)\d{2})\)/)?.[1],
    cleanTitle,
    slug,
    igdbSlug,
    id: game.id,
    sha1: game.id,
    crc32: game.crc,
    title: game.title,
    system: game.system,
    core: systems.find((s) => s.name === game.system)?.core,
    serial: game.serial,
    region: game.region,
    language: game.language,
    series: false,
  });
}

export async function resolveRomM(base: string, game: Game, signal: AbortSignal) {
  const endpoint = base + "/api/roms";
  const lookup = (query: string) =>
    serviceFetch(endpoint + "/by-hash?" + query, {
      credentials: "include",
      signal,
      referrerPolicy: "no-referrer",
      redirect: "error",
    });
  let response = await lookup("sha1_hash=" + encodeURIComponent(game.id));
  // The NES catalog uses headerless SHA-1 but the playable dump's CRC.
  if (response.status === 404 && game.crc)
    response = await lookup("crc_hash=" + encodeURIComponent(game.crc));
  if (response.status === 404) throw new ServiceError("Game not found in this RomM library.");
  if (response.status === 401 || response.status === 403)
    throw new ServiceError("Sign in to RomM and allow its session cookie, then try again.");
  if (!response.ok) throw new ServiceError("RomM lookup failed (HTTP " + response.status + ").");
  const rom = await response.json();
  if (!Number.isSafeInteger(rom?.id) || rom.id <= 0)
    throw new ServiceError("Invalid RomM game response.");
  const player = game.system === "DOS" ? "jsdos" : "ejs";
  const name =
    typeof rom.fs_name === "string" &&
    rom.fs_name &&
    !/[/\\]/.test(rom.fs_name) &&
    !/^\.{1,2}$/.test(rom.fs_name)
      ? rom.fs_name
      : game.id;
  return {
    player: base + "/rom/" + rom.id + "/" + player,
    content: endpoint + "/" + rom.id + "/content/" + encodeURIComponent(name),
  };
}

const limit = 1024 ** 3;
export async function downloadRom(url: string, game: Game, romm: boolean, signal: AbortSignal) {
  const response = await serviceFetch(url, {
    signal,
    credentials: romm ? "include" : "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
  });
  if (!response.ok || !response.body)
    throw new ServiceError("ROM download failed (HTTP " + response.status + ").");
  const type = response.headers.get("content-type") ?? "";
  if (/text\/html|application\/json/i.test(type))
    throw new ServiceError("Expected a ROM file. Check the provider URL and sign-in.");
  const reader = response.body.getReader();
  const parts: BlobPart[] = [];
  let size = 0;
  const tooLarge = async (): Promise<never> => {
    await reader.cancel();
    throw new ServiceError("The ROM exceeds 1 GiB.");
  };
  if (Number(response.headers.get("content-length")) > limit) return tooLarge();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) return tooLarge();
    parts.push(value);
  }
  if (!size) throw new ServiceError("The provider returned an empty ROM.");
  const disposition = response.headers.get("content-disposition");
  const filename =
    disposition?.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i)?.[1] ||
    new URL(response.url || url).pathname.split("/").pop() ||
    "";
  let name = filename;
  try {
    name = decodeURIComponent(filename);
  } catch {
    // A plain Content-Disposition filename can contain a literal percent sign.
  }
  name = name.split(/[/\\]/).pop() ?? "";
  const file = new File(parts, name);
  // Extensionless download endpoints often serve ZIPs as application/octet-stream.
  const zip = (await file.slice(0, 4).text()) === "PK\x03\x04";
  if (zip && !/\.(zip|dosz)$/i.test(name)) return new File([file], (name || game.id) + ".zip");
  if (/\.[a-z0-9]+$/i.test(name)) return file;
  const ext = systems.find((s) => s.name === game.system)?.extensions[0] ?? "bin";
  return new File([file], game.id + "." + ext);
}
