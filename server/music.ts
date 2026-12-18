// GET /api/music: a fixed set of read-only YouTube Music lookups.
//
//   view=top                                   most played music videos in a region
//   view=search     &type=…&q=…                songs, artists, albums or playlists
//   view=genres                                moods and genres
//   view=genre      &id=…&type=…               songs, albums or playlists of one
//   view=collection &kind=…&id=…&type=…        contents of an artist, album or playlist
//
// Every view takes `region`; search and collection also take a `cursor`.
// YouTube sends no CORS headers, which is why the browser can't ask it directly.
import { errorResponse, PublicError, privateJson, sharedJson } from "./respond";
import * as youtube from "./youtube-music";

const HOUR = 3600;
const TYPES = ["songs", "artists", "albums", "playlists"] as const;
const COLLECTION_IDS = {
  artists: /^(?:MPLA)?UC[\w-]{22}$/,
  albums: /^MPREb_[\w-]{4,40}$/,
  playlists: /^(?:VL)?(?:PL|RDCLAK5uy_|OLAK5uy_)[\w-]{8,60}$/,
};

function read(params: URLSearchParams, name: string, valid: (value: string) => boolean): string {
  const value = params.get(name)?.trim() ?? "";
  if (!valid(value)) throw new PublicError(400, `Invalid ${name}.`);
  return value;
}
function oneOf<const T extends string>(
  params: URLSearchParams,
  name: string,
  values: readonly T[],
): T {
  const value = read(params, name, (v) => (values as readonly string[]).includes(v));
  const found = values.find((v) => v === value);
  if (!found) throw new PublicError(400, `Invalid ${name}.`);
  return found;
}
const matching = (pattern: RegExp) => (value: string) => pattern.test(value);

/**
 * A validated lookup: the canonical query string that names it, and how to run it.
 * The cache key is the canonical string, so unknown or reordered parameters can't
 * create cache entries of their own.
 */
export function parseMusicRequest(params: URLSearchParams): {
  key: string;
  seconds: number;
  run: () => Promise<unknown>;
} {
  const region = (params.get("region") || "US").toUpperCase();
  if (!/^[A-Z]{2}$/.test(region)) throw new PublicError(400, "Invalid region.");
  const canonical = (values: Record<string, string>) =>
    new URLSearchParams({ ...values, region }).toString();

  if (params.has("cursor")) {
    const view = oneOf(params, "view", ["search", "collection"]);
    const cursor = read(params, "cursor", matching(/^[\w%=+/-]{8,4000}$/));
    return {
      key: canonical({ view, cursor }),
      seconds: HOUR,
      run: () => youtube.continuation(view, cursor, region),
    };
  }
  const view = oneOf(params, "view", ["top", "genres", "search", "genre", "collection"]);
  switch (view) {
    case "top":
      return { key: canonical({ view }), seconds: HOUR, run: () => youtube.topSongs(region) };
    case "genres":
      return {
        key: canonical({ view }),
        seconds: 24 * HOUR,
        run: async () => ({ rows: await youtube.genres(region), cursor: null }),
      };
    case "search": {
      const type = oneOf(params, "type", TYPES);
      const q = read(params, "q", (value) => value.length > 0 && value.length <= 180);
      return {
        key: canonical({ view, type, q }),
        seconds: HOUR,
        run: () => youtube.search(type, q, region),
      };
    }
    case "genre": {
      const type = oneOf(params, "type", ["songs", "albums", "playlists"]);
      const id = read(params, "id", matching(/^[\w%=+/-]{8,200}$/));
      return {
        key: canonical({ view, type, id }),
        seconds: HOUR,
        run: () => youtube.genre(id, type, region),
      };
    }
    case "collection": {
      const kind = oneOf(params, "kind", ["artists", "albums", "playlists"]);
      const id = read(params, "id", matching(COLLECTION_IDS[kind]));
      const type = oneOf(params, "type", ["songs", "albums"]);
      return {
        key: canonical({ view, kind, id, type }),
        seconds: HOUR,
        run: () => youtube.collection(kind, id, type, region),
      };
    }
  }
}

export async function handleMusic(
  request: Request,
  waitUntil: (work: Promise<unknown>) => void,
): Promise<Response> {
  if (request.method !== "GET") return privateJson({ error: "Use GET." }, 405);
  try {
    const lookup = parseMusicRequest(new URL(request.url).searchParams);
    // Worker responses aren't cached at the edge by themselves; the Cache API keeps them.
    const key = new Request(new URL("/api/music?" + lookup.key, request.url).toString());
    const cache = caches.default;
    const cached = await cache.match(key);
    if (cached) return cached;
    const response = sharedJson(await lookup.run(), lookup.seconds);
    waitUntil(cache.put(key, response.clone()));
    return response;
  } catch (error) {
    return errorResponse(error, "YouTube Music");
  }
}
