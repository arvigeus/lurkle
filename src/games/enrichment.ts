import type { Keys } from "../settings/services";
import type { Enrichment } from "./enrichmentTypes";
import { getJson } from "../lib/http";
import type { Game } from "./catalog";

// A settings save or restore replaces the keys object. Never reuse another set's results.
const caches = new WeakMap<Keys, Map<string, Enrichment>>();
const empty: Keys = {};
export async function enrich(game: Game, signal: AbortSignal, keys: Keys = empty) {
  if (game.url || !/^[a-f0-9]{40}$/i.test(game.id)) return {};
  const cache = caches.get(keys) ?? new Map<string, Enrichment>();
  caches.set(keys, cache);
  const { igdbClientId: client, igdbClientSecret: secret } = keys;
  const key = game.id + ":" + (game.crc ?? "");
  const previous = cache.get(key);
  if (previous) return previous;
  const data = await getJson<Enrichment>("/api/game-details", {
    method: "POST",
    secret: true,
    signal,
    headers: {
      ...(client && secret && /^[a-zA-Z0-9_-]+$/.test(client + secret)
        ? { Authorization: "Basic " + btoa(client + ":" + secret) }
        : {}),
      "X-Game-SHA1": game.id,
      ...(game.crc ? { "X-Game-CRC32": game.crc } : {}),
    },
  });
  if (data.problem) return data;
  if (cache.size >= 100) cache.delete(cache.keys().next().value!);
  cache.set(key, data);
  return data;
}
