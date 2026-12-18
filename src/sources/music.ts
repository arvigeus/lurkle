// YouTube Music, read through this site's /api/music Worker.
import * as v from "valibot";
import { getJson, ServiceError } from "../lib/http";
import type { MusicCollection, MusicCollectionType, Track } from "../media";
import type { Page } from "./types";

export type MusicType = "songs" | MusicCollectionType;
export const MUSIC_TYPES: Record<MusicType, string> = {
  songs: "Songs",
  artists: "Artists",
  albums: "Albums",
  playlists: "Playlists",
};

export interface MusicSelection {
  query: string;
  type: MusicType;
  genre: string;
  collection?: { type: MusicCollectionType; id: string };
}

const Row = v.variant("type", [
  v.object({
    type: v.literal("songs"),
    videoId: v.pipe(v.string(), v.regex(/^[\w-]{11}$/)),
    name: v.string(),
    artist: v.optional(v.string()),
    album: v.optional(v.string()),
    durationMs: v.optional(v.number()),
    art: v.optional(v.string()),
  }),
  v.object({
    type: v.picklist(["artists", "albums", "playlists"]),
    id: v.string(),
    name: v.string(),
    meta: v.string(),
    art: v.optional(v.string()),
  }),
]);
const MusicPage = v.object({ rows: v.array(Row), cursor: v.nullable(v.string()) });
const GenreList = v.object({
  rows: v.array(v.object({ id: v.string(), name: v.string(), group: v.string() })),
});

async function request<const T extends v.GenericSchema>(
  schema: T,
  params: Record<string, string>,
  signal: AbortSignal,
): Promise<v.InferOutput<T>> {
  const data = await getJson("/api/music?" + new URLSearchParams(params), {
    signal,
    timeout: 15000,
  });
  const parsed = v.safeParse(schema, data);
  if (!parsed.success)
    throw new ServiceError("The music catalog sent an answer Lurkle can’t read.");
  return parsed.output;
}

/** Without a search or genre, these types have nothing to list. */
export function musicPrompt(s: MusicSelection): string {
  if (s.collection || s.query || s.type === "songs") return "";
  if (s.type === "artists") return "Search for artists to browse their songs.";
  if (!s.genre) return `Search for ${s.type} or choose a genre.`;
  return "";
}

function view(s: MusicSelection, playlist: string): { view: string } & Record<string, string> {
  if (s.collection)
    return {
      view: "collection",
      kind: s.collection.type,
      id: s.collection.id,
      type: s.collection.type === "artists" && s.type === "albums" ? "albums" : "songs",
    };
  if (s.query) return { view: "search", type: s.type, q: s.query.slice(0, 180) };
  if (s.genre) return { view: "genre", type: s.type === "artists" ? "songs" : s.type, id: s.genre };
  if (playlist) return { view: "collection", kind: "playlists", id: playlist, type: "songs" };
  return { view: "top" };
}

/**
 * One page of music. YouTube can't search inside a collection, so there the
 * query filters the rows instead.
 */
export async function browseMusic(
  s: MusicSelection,
  cursor: string | undefined,
  region: string,
  playlist: string,
  signal: AbortSignal,
): Promise<Page<Track | MusicCollection>> {
  const params = view(s, playlist);
  const { rows, cursor: next } = await request(
    MusicPage,
    cursor
      ? { view: params.view === "search" ? "search" : "collection", cursor, region }
      : { ...params, region },
    signal,
  );
  const term = s.collection ? s.query.toLowerCase() : "";
  const items = rows.map((row): Track | MusicCollection =>
    row.type === "songs"
      ? {
          kind: "track",
          space: "music",
          videoId: row.videoId,
          name: row.name,
          artist: row.artist,
          album: row.album,
          durationMs: row.durationMs,
          art: row.art,
        }
      : {
          kind: "collection",
          space: "music",
          type: row.type,
          id: row.id,
          name: row.name,
          meta: row.meta,
          art: row.art,
        },
  );
  return {
    items: items.filter((x) =>
      [x.name, x.kind === "track" ? [x.artist, x.album] : x.meta]
        .flat()
        .join(" ")
        .toLowerCase()
        .includes(term),
    ),
    next: next ?? undefined,
  };
}

export async function musicGenres(region: string, signal: AbortSignal) {
  return (await request(GenreList, { view: "genres", region }, signal)).rows;
}
