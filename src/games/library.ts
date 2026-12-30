import { serviceFetch } from "../lib/cooldown";
import { thumbnail } from "./catalog";
import { createStore, promisifyRequest, set, values } from "idb-keyval";
import { createSignal } from "solid-js";
import { secure } from "../lib/url";
import type { Game } from "./catalog";

export type Entry = Game & { favorite?: boolean };
export const library = createStore("lurkle-games", "games");
export const [saved, setSaved] = createSignal(new Map<string, Entry>());
export const readGames = () => values<Entry>(library);

export function webArtwork(game: Game) {
  const site = secure(game.url);
  const sources = [game.art, game.icon, site && new URL("/favicon.ico", site).href];
  return [...new Set(sources.filter((url): url is string => !!url))];
}

export function cover(game: Game) {
  const site = secure(game.url);
  if (!site && game.art?.startsWith("https://thumbnails.libretro.com/"))
    return thumbnail(game.system, game.title, "Boxarts");
  return site ? webArtwork(game)[0] : game.art;
}

// A backup replaces bookmarks and stars. Installed files and their local
// metadata always win, even when the backup contains the same checksum.
export function mergeGames(local: Entry[], incoming: Entry[]) {
  const next = new Map(incoming.map((game) => [game.id, game]));
  for (const game of local) {
    if (!game.file) continue;
    const favorite = next.get(game.id)?.favorite ?? false;
    next.set(game.id, !!game.favorite === favorite ? game : { ...game, favorite });
  }
  return next;
}

export async function restoreGames(incoming: Entry[]) {
  const next = await library("readwrite", async (store) => {
    const local: Entry[] = await promisifyRequest(store.getAll());
    const merged = mergeGames(local, incoming);
    for (const game of local) {
      const updated = merged.get(game.id);
      if (!updated) store.delete(game.id);
      else if (updated.file && updated !== game) store.put(updated, game.id);
    }
    for (const game of merged.values()) if (!game.file) store.put(game, game.id);
    await promisifyRequest(store.transaction);
    return merged;
  });
  setSaved(next);
}

// Some WebKit storage modes reject File objects in IndexedDB. Keep the
// normal lazy File representation wherever possible to limit memory use.
export async function storeGame(entry: Entry) {
  try {
    await set(entry.id, entry, library);
    return entry;
  } catch (error) {
    if (
      !(entry.file instanceof File) ||
      (error instanceof DOMException && error.name === "QuotaExceededError")
    )
      throw error;
    const fallback = {
      ...entry,
      file: { name: entry.file.name, buffer: await entry.file.arrayBuffer() },
    };
    await set(entry.id, fallback, library);
    return fallback;
  }
}

export async function webMetadata(
  address: string,
): Promise<Pick<Game, "art" | "icon" | "description">> {
  try {
    const url = new URL(address);
    url.hash = "";
    const response = await serviceFetch("/api/game-metadata", {
      method: "POST",
      headers: { "X-Game-URL": url.href },
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) {
      const data = await response.json();
      return {
        art: secure(data.art),
        icon: secure(data.icon),
        description: typeof data.description === "string" ? data.description : undefined,
      };
    }
  } catch {
    // Offline bookmarks still get a conventional favicon.
  }
  return {};
}
