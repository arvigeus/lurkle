import { upstreamFetch } from "./upstream";
// An anonymous client for InnerTube, the private JSON API behind
// music.youtube.com. Google neither documents nor guarantees it, so everything
// that depends on its response layout stays in this file.
//
// Only catalog metadata is read here. Playback uses YouTube's embedded player.
import { PublicError } from "./respond";

export type RowType = "songs" | "artists" | "albums" | "playlists";

export type MusicRow =
  | {
      type: "songs";
      videoId: string;
      name: string;
      artist?: string;
      album?: string;
      durationMs?: number;
      art?: string;
    }
  | {
      type: "artists" | "albums" | "playlists";
      id: string;
      name: string;
      meta: string;
      art?: string;
    };

export interface MusicPage {
  rows: MusicRow[];
  /** Continues the list; null on the last page. */
  cursor: string | null;
}

export interface Genre {
  id: string;
  name: string;
  group: string;
}

const ORIGIN = "https://music.youtube.com";
const SEPARATOR = " • ";
const DURATION = /^\d+(?::\d\d)+$/;

// The site's own search chips. The letters after "EgWKAQI" select the result type.
export const SEARCH_FILTERS: Record<RowType, string> = {
  songs: "EgWKAQIIAWoQEAMQBBAJEAoQBRAREBAQFQ==",
  albums: "EgWKAQIYAWoQEAMQBBAJEAoQBRAREBAQFQ==",
  artists: "EgWKAQIgAWoQEAMQBBAJEAoQBRAREBAQFQ==",
  playlists: "EgWKAQIoAWoQEAMQBBAJEAoQBRAREBAQFQ==",
};
const COLLECTION_TYPES: Record<string, "artists" | "albums" | "playlists"> = {
  MUSIC_PAGE_TYPE_ALBUM: "albums",
  MUSIC_PAGE_TYPE_ARTIST: "artists",
  MUSIC_PAGE_TYPE_PLAYLIST: "playlists",
};
// The first subtitle segment repeats the type. "Single" and "EP" stay: they say more.
const REDUNDANT_LABELS = ["Album", "Artist", "Playlist"];

// The response is a deep tree of renderer objects. It is read as untyped JSON
// through the helpers below, which check each value before using it.
type Json = unknown;

const isObject = (value: Json): value is Record<string, Json> =>
  typeof value === "object" && value !== null;
const field = (value: Json, ...path: string[]): Json =>
  path.reduce<Json>((node, key) => (isObject(node) ? node[key] : undefined), value);
const string = (value: Json) => (typeof value === "string" ? value : undefined);
const list = (value: Json): Json[] => (Array.isArray(value) ? value : []);

// A generic HTTP client gets an unsupported-browser page without web configuration.
const userAgent =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
interface WebClient {
  version: string;
  key?: string;
}
let webClient: { expires: number; value: WebClient } | undefined;

/** Read the public web client's current version instead of guessing its release date. */
async function clientConfig(refresh = false): Promise<WebClient> {
  if (!refresh && webClient && webClient.expires > Date.now()) return webClient.value;

  const response = await upstreamFetch(ORIGIN, {
    headers: { "User-Agent": userAgent },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new PublicError(502, "YouTube Music configuration is unavailable.");
  const html = await response.text();
  const version = /"INNERTUBE_CONTEXT_CLIENT_VERSION"\s*:\s*"([\d.]+)"/.exec(html)?.[1];
  const key = /"INNERTUBE_API_KEY"\s*:\s*"([\w-]+)"/.exec(html)?.[1];
  if (!version) throw new PublicError(502, "YouTube Music configuration has changed.");
  const value = { version, key };
  // Store only resolved data. Worker requests cannot share pending network I/O.
  webClient = { expires: Date.now() + 30 * 60 * 1000, value };
  return value;
}

async function innertube(endpoint: string, body: object, region: string): Promise<Json> {
  async function send(client: WebClient) {
    const params = new URLSearchParams({ prettyPrint: "false" });
    if (client.key) params.set("key", client.key);
    return upstreamFetch(`${ORIGIN}/youtubei/v1/${endpoint}?${params.toString()}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: ORIGIN,
        "User-Agent": userAgent,
        "X-YouTube-Client-Name": "67",
        "X-YouTube-Client-Version": client.version,
      },
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        ...body,
        context: {
          // Parsing relies on English labels.
          client: {
            clientName: "WEB_REMIX",
            clientVersion: client.version,
            hl: "en",
            gl: region === "ZZ" ? undefined : region,
          },
        },
      }),
    });
  }
  let response = await send(await clientConfig());
  // A stale web client can be rejected between refreshes.
  if (response.status === 400 || response.status === 403)
    response = await send(await clientConfig(true));
  if (!response.ok) throw new PublicError(502, `YouTube Music returned HTTP ${response.status}.`);
  return response.json();
}
const browse = (browseId: string, region: string, extra: object = {}) =>
  innertube("browse", { browseId, ...extra }, region);

/** Every value stored under `key`, depth first and in document order. */
export function findAll(node: Json, key: string, found: Json[] = []): Json[] {
  if (!isObject(node)) return found;
  for (const [name, value] of Object.entries(node)) {
    if (name === key) found.push(value);
    findAll(value, key, found);
  }
  return found;
}
const find = (node: Json, key: string) => findAll(node, key)[0];
const text = (value: Json) =>
  list(field(value, "runs"))
    .map((run) => string(field(run, "text")) ?? "")
    .join("");
const segments = (value: Json) => text(value).split(SEPARATOR).filter(Boolean);
const pageType = (endpoint: Json) =>
  string(
    field(
      endpoint,
      "browseEndpointContextSupportedConfigs",
      "browseEndpointContextMusicConfig",
      "pageType",
    ),
  );

/** Largest cover, resized where the image host supports it. */
function cover(node: Json) {
  const url = string(field(list(find(node, "thumbnails")).at(-1), "url"));
  return url?.replace(/=w\d+-h\d+/, "=w400-h400").replace(/=s\d+(?=$|-)/, "=s400");
}

function milliseconds(duration: string | undefined) {
  if (!duration || !DURATION.test(duration)) return undefined;
  return duration.split(":").reduce((total, part) => total * 60 + Number(part), 0) * 1000;
}

function collectionRow(
  endpoint: Json,
  name: string,
  subtitle: Json,
  art: string | undefined,
): MusicRow | undefined {
  const type = COLLECTION_TYPES[pageType(endpoint) ?? ""];
  const id = string(field(endpoint, "browseId"));
  if (!type || !id || !name) return;
  const details = segments(subtitle);
  if (REDUNDANT_LABELS.includes(details[0] ?? "")) details.shift();
  return { type, id, name, meta: details.join(" · "), art };
}

interface Inherited {
  artist?: string;
  album?: string;
  art?: string;
}

/** A table row: a song, or an artist, album or playlist result. */
export function listRow(item: Json, inherited: Inherited = {}): MusicRow | undefined {
  const columns = list(field(item, "flexColumns")).map((c) =>
    field(c, "musicResponsiveListItemFlexColumnRenderer", "text"),
  );
  const name = text(columns[0]);
  const endpoint = field(item, "navigationEndpoint", "browseEndpoint");
  if (endpoint) return collectionRow(endpoint, name, columns[1], cover(field(item, "thumbnail")));

  const videoId =
    string(field(item, "playlistItemData", "videoId")) ??
    string(field(find(columns[0], "watchEndpoint"), "videoId"));
  // Greyed-out rows are unavailable in the region.
  if (
    !videoId ||
    !/^[\w-]{11}$/.test(videoId) ||
    !name ||
    field(item, "musicItemRendererDisplayPolicy")
  )
    return;

  const credits = segments(columns[1]);
  const album = columns
    .slice(1)
    .flatMap((column) => list(field(column, "runs")))
    .find(
      (run) =>
        COLLECTION_TYPES[pageType(field(run, "navigationEndpoint", "browseEndpoint")) ?? ""] ===
        "albums",
    );
  const duration =
    text(
      field(
        list(field(item, "fixedColumns"))[0],
        "musicResponsiveListItemFixedColumnRenderer",
        "text",
      ),
    ) || credits.find((part) => DURATION.test(part));
  return {
    type: "songs",
    videoId,
    name,
    artist: credits[0] || inherited.artist,
    album: string(field(album, "text")) || inherited.album,
    durationMs: milliseconds(duration),
    art: cover(field(item, "thumbnail")) || inherited.art,
  };
}

/** A card from a carousel or grid. Only collections use this layout. */
function cardRow(item: Json) {
  return collectionRow(
    field(item, "navigationEndpoint", "browseEndpoint"),
    text(field(item, "title")),
    field(item, "subtitle"),
    cover(field(item, "thumbnailRenderer")),
  );
}

export function rowsFrom(contents: Json, inherited?: Inherited): MusicRow[] {
  return list(contents).flatMap((entry) => {
    const row = field(entry, "musicResponsiveListItemRenderer");
    if (row) return listRow(row, inherited) ?? [];
    const card = field(entry, "musicTwoRowItemRenderer");
    return card ? (cardRow(card) ?? []) : [];
  });
}

function cursorFrom(shelf: Json, contents: Json): string | null {
  return (
    string(field(list(field(shelf, "continuations"))[0], "nextContinuationData", "continuation")) ??
    string(
      field(
        list(contents).at(-1),
        "continuationItemRenderer",
        "continuationEndpoint",
        "continuationCommand",
        "token",
      ),
    ) ??
    null
  );
}
const page = (
  shelf: Json,
  contents: Json = field(shelf, "contents"),
  inherited?: Inherited,
): MusicPage => ({
  rows: rowsFrom(contents, inherited),
  cursor: cursorFrom(shelf, contents),
});

/** Most played music videos in a region. Regions without a chart get the global one. */
export async function topSongs(region: string): Promise<MusicPage> {
  const charts = await browse("FEmusic_charts", region, { formData: { selectedValues: [region] } });
  const playlists = findAll(charts, "musicTwoRowItemRenderer").flatMap((card) => {
    const row = cardRow(card);
    return row?.type === "playlists" ? [row] : [];
  });
  const chart =
    playlists.find((row) => row.name.startsWith("Top 100 Music Videos")) ?? playlists[0];
  if (!chart) throw new PublicError(502, "YouTube Music returned no charts.");
  return playlist(chart.id, region);
}

export async function search(type: RowType, query: string, region: string): Promise<MusicPage> {
  const data = await innertube("search", { query, params: SEARCH_FILTERS[type] }, region);
  return page(find(data, "musicShelfRenderer"));
}

/** Moods and genres from the site's own Explore page. */
export async function genres(region: string): Promise<Genre[]> {
  const data = await browse("FEmusic_moods_and_genres", region);
  return findAll(data, "gridRenderer").flatMap((grid) => {
    const group = text(field(grid, "header", "gridHeaderRenderer", "title"));
    return list(field(grid, "items")).flatMap((entry) => {
      const item = field(entry, "musicNavigationButtonRenderer");
      const id = string(field(item, "clickCommand", "browseEndpoint", "params"));
      const name = text(field(item, "buttonText"));
      return id && name ? [{ id, name, group }] : [];
    });
  });
}

/** Songs, albums or playlists featured on a genre page. */
export async function genre(
  id: string,
  type: "songs" | "albums" | "playlists",
  region: string,
): Promise<MusicPage> {
  const data = await browse("FEmusic_moods_and_genres_category", region, { params: id });
  const rows = [
    ...findAll(data, "musicCarouselShelfRenderer").map((shelf) => field(shelf, "contents")),
    ...findAll(data, "gridRenderer").map((grid) => field(grid, "items")),
  ].flatMap((contents) => rowsFrom(contents));
  const matches = rows.filter((row) => row.type === type);
  // Mood pages list playlists only; their songs come from the first one.
  const featured = rows.find((row) => row.type === "playlists");
  if (!matches.length && type === "songs" && featured && featured.type !== "songs")
    return playlist(featured.id, region);
  return { rows: matches, cursor: null };
}

async function playlist(id: string, region: string): Promise<MusicPage> {
  const data = await browse(id.startsWith("VL") ? id : "VL" + id, region);
  const shelf = find(data, "musicPlaylistShelfRenderer");
  if (!shelf) throw new PublicError(404, "This playlist is unavailable.");
  return page(shelf);
}

async function album(id: string, region: string): Promise<MusicPage> {
  const data = await browse(id, region);
  const header = find(data, "musicResponsiveHeaderRenderer");
  const shelf = find(data, "musicShelfRenderer");
  if (!header || !shelf) throw new PublicError(404, "This album is unavailable.");
  // Album tracks leave out what the page header states.
  return page(shelf, field(shelf, "contents"), {
    artist: text(field(header, "straplineTextOne")),
    album: text(field(header, "title")),
    art: cover(field(header, "thumbnail")),
  });
}

async function artist(id: string, type: "songs" | "albums", region: string): Promise<MusicPage> {
  const data = await browse(id, region);
  if (type === "songs") {
    const shelf = find(data, "musicShelfRenderer");
    const all = string(field(shelf, "bottomEndpoint", "browseEndpoint", "browseId"));
    return all ? playlist(all, region) : page(shelf);
  }
  // "Albums" and "Singles & EPs" are separate shelves of ten, each linking to a full page.
  const shelves = findAll(data, "musicCarouselShelfRenderer").filter(
    (shelf) => rowsFrom(field(shelf, "contents"))[0]?.type === "albums",
  );
  const groups = await Promise.all(
    shelves.map(async (shelf) => {
      const more = find(field(shelf, "header"), "browseEndpoint");
      const browseId = string(field(more, "browseId"));
      if (!browseId?.startsWith("MPAD")) return rowsFrom(field(shelf, "contents"));
      const full = await browse(browseId, region, { params: string(field(more, "params")) });
      return rowsFrom(field(find(full, "gridRenderer"), "items"));
    }),
  );
  return { rows: groups.flat(), cursor: null };
}

export function collection(
  kind: "artists" | "albums" | "playlists",
  id: string,
  type: "songs" | "albums",
  region: string,
): Promise<MusicPage> {
  if (kind === "albums") return album(id, region);
  if (kind === "playlists") return playlist(id, region);
  return artist(id, type, region);
}

/** The next page of a search or collection, from a previous page's cursor. */
export async function continuation(
  view: "search" | "collection",
  cursor: string,
  region: string,
): Promise<MusicPage> {
  const data = await innertube(
    view === "search" ? "search" : "browse",
    { continuation: cursor },
    region,
  );
  const shelf = find(data, "musicShelfContinuation");
  return page(shelf, field(shelf, "contents") ?? find(data, "continuationItems") ?? []);
}
