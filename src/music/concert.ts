import { mediaLink } from "../lib/mediaLink";
import { secure } from "../lib/url";
import type { Concert, Performance } from "../media";
import { getJson, ServiceError } from "../lib/http";

interface ArchiveAudio {
  name: string;
  title?: string;
  track?: string;
  disc?: string;
  length?: string;
  source?: string;
  original?: string;
  private?: string | boolean;
}

/** Resolve the public MP3 files only when someone opens an Archive concert. */
export async function archiveConcertTracks(
  show: Concert,
  signal: AbortSignal,
): Promise<Performance[]> {
  const id = show.id.slice("archive-".length);
  if (!show.id.startsWith("archive-") || !/^[\w-][\w.-]*$/.test(id))
    throw new ServiceError("Invalid Archive concert.");
  const data = await getJson<{ files?: ArchiveAudio[] }>("https://archive.org/metadata/" + id, {
    signal,
  });
  const files = new Map<string, ArchiveAudio>();
  for (const file of data.files ?? []) {
    if (
      !/\.mp3$/i.test(file.name) ||
      file.private === true ||
      file.private === "true" ||
      file.name.split("/").some((part) => !part || part === "." || part === "..")
    )
      continue;
    const key = file.original || file.name;
    const previous = files.get(key);
    if (!previous || file.source === "original" || /_64kb\.mp3$/i.test(previous.name))
      files.set(key, file);
  }
  const number = (value?: string) => Number.parseInt(value ?? "", 10) || 0;
  const duration = (value?: string) => {
    const seconds = (value ?? "").split(":").reduce((n, part) => n * 60 + Number(part), 0);
    return Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) : undefined;
  };
  const rows = [...files.values()].sort(
    (a, b) =>
      number(a.disc) - number(b.disc) ||
      (a.track && b.track ? number(a.track) - number(b.track) : 0) ||
      a.name.localeCompare(b.name, "en", { numeric: true }),
  );
  if (!rows.length) throw new ServiceError("This concert has no public MP3 tracks.");
  return rows.map((file, index) => ({
    kind: "performance",
    space: "music",
    id: show.id + "/" + file.name,
    name: file.title?.trim() || "Track " + (index + 1),
    artist: show.artist,
    album: show.name,
    durationMs: duration(file.length),
    url:
      "https://archive.org/download/" +
      id +
      "/" +
      file.name.split("/").map(encodeURIComponent).join("/"),
  }));
}

export function parseParts(text: string) {
  const seen = new Set<string>();
  const parts = text.split(/\r?\n/).flatMap((line, i) => {
    if (!line.trim()) return [];
    const match = /^(?:(.*?)\s*\|\s*)?(https:\/\/\S+)$/i.exec(line.trim());
    const url = secure(match?.[2]);
    if (!url) throw new ServiceError("Check the HTTPS link on line " + (i + 1) + ".");
    const key = JSON.stringify(mediaLink(url));
    if (seen.has(key)) throw new ServiceError("Line " + (i + 1) + " repeats an earlier recording.");
    seen.add(key);
    return [{ name: match?.[1]?.trim() ?? "", url }];
  });
  if (!parts.length) throw new ServiceError("Paste at least one recording link.");
  return parts;
}
export function setlist(show: Concert) {
  return show.parts.map((part, i) => {
    const link = mediaLink(part.url)!;
    const name = part.name || (show.parts.length === 1 ? show.name : "Part " + (i + 1));
    const track: Performance | undefined =
      link.kind === "youtube" || link.kind === "direct"
        ? {
            kind: "performance",
            space: "music",
            id: show.id + "/" + (link.kind === "youtube" ? link.videoId : link.url),
            name,
            artist: show.artist,
            album: name === show.name ? undefined : show.name,
            ...(link.kind === "youtube"
              ? { videoId: link.videoId }
              : { url: link.url, video: link.video }),
          }
        : undefined;
    return { name, link, track, url: part.url };
  });
}
// A page or separate embedded player needs a click. Never skip across one.
export function concertQueue(parts: ReturnType<typeof setlist>, index: number) {
  let first = index;
  while (first > 0 && parts[first - 1].track) first--;
  const queue: Performance[] = [];
  for (const part of parts.slice(first)) {
    if (!part.track) break;
    queue.push(part.track);
  }
  return queue;
}
