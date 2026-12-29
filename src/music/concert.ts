import { mediaLink } from "../lib/mediaLink";
import { secure } from "../lib/url";
import { ServiceError } from "../lib/http";
import type { Concert, Performance } from "../media";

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
