import { archiveBookId, archiveId, gutenbergId } from "../lib/bookIds";
import { getJson, request, ServiceError } from "../lib/http";
import type { Book } from "../media";

export type ReadingSource =
  | { kind: "scan"; id: string; work?: string; language?: string }
  | { kind: "manga"; id: string; title: string; alternate?: string }
  | { kind: "text"; id: string };
export interface Volume {
  name: string;
  count: number;
  cover?: string;
  description?: string;
  image?: (page: number) => string;
  text?: string[];
  chapter?: string;
  chapterNumber?: number;
  alternatives?: string[];
  origin?: string;
  archiveScan?: string;
  resumeScan?: string;
  archiveId?: string;
  external?: string;
}
export function readingSources(book: Book, extra?: string): ReadingSource[] {
  if (/^manga-[1-9]\d*$/.test(book.id))
    return [{ kind: "manga", id: book.id.slice(6), title: book.name, alternate: book.romaji }];
  const ref = archiveBookId(book.id);
  if (ref?.shelf === "comics" || ref?.shelf === "periodicals")
    return [{ kind: "scan", id: ref.identifier }];
  if (!/^OL\d+W$/.test(book.id)) return [];
  const sources: ReadingSource[] = [];
  const scan = /^https:\/\/archive\.org\/(?:embed|details)\/([\w.-]+)$/.exec(
    book.reader ?? "",
  )?.[1];
  if (scan) sources.push({ kind: "scan", id: scan, work: book.id, language: book.language });
  const text = book.gutenbergId ?? extra;
  if (text && gutenbergId.test(text)) sources.push({ kind: "text", id: text });
  return sources;
}

interface Metadata {
  metadata: { imagecount?: string; "access-restricted-item"?: string | boolean };
  files: { name: string; description?: string; filecount?: string; private?: string | boolean }[];
  server?: string;
  dir?: string;
}
const positive = (value: unknown) =>
  Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 0;
// Keep the original scan name for bookmarks and Archive page requests.
export function scanLabel(name: string) {
  return (
    name
      .split("/")
      .map((part) =>
        part
          .replaceAll("_", " ")
          .replace(/([a-z])([A-Z])/g, "$1 $2")
          .replace(/([a-z]{2})(\d)/g, "$1 $2")
          .replace(/(\d)-(?=[A-Za-z])/g, "$1 – ")
          .replace(/\s+/g, " ")
          .trim(),
      )
      .filter((part, i, parts) => part && !parts[i + 1]?.startsWith(part + " "))
      .join(" · ") || name
  );
}

export function scanVolumes(id: string, data: Metadata): Volume[] {
  const restricted = data.metadata?.["access-restricted-item"];
  if (!data.metadata || restricted === true || restricted === "true") return [];
  const scans = data.files
    .filter(
      (file) => file.name.endsWith("_jp2.zip") && file.private !== true && file.private !== "true",
    )
    .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  const imageCount = positive(data.metadata.imagecount);
  const base = "https://archive.org/download/" + id;
  if (!scans.length)
    return imageCount && !data.files.some((file) => file.name.endsWith("_jp2.zip"))
      ? [
          {
            name: id,
            count: imageCount,
            image: (page) => base + "/page/n" + (page - 1) + "_w900.jpg",
          },
        ]
      : [];
  return scans.flatMap((file) => {
    const name = file.name.slice(0, -8);
    const count = (scans.length === 1 && imageCount) || positive(file.filecount);
    if (!count) return [];
    const { server, dir } = data;
    const image = (page: number, width = 900) => {
      const path = "n" + (page - 1) + "_w" + width + ".jpg";
      if (scans.length === 1) return base + "/page/" + path;
      // The download redirect double-encodes punctuation in multi-volume prefixes.
      if (server && /^[\w.-]+\.archive\.org$/.test(server) && dir?.endsWith("/items/" + id)) {
        return (
          "https://" +
          server +
          "/BookReader/BookReaderImages.php?" +
          new URLSearchParams({ id, itemPath: dir, server, subPrefix: name, page: path })
        );
      }
      return base + "/" + encodeURIComponent(name) + "/page/" + path;
    };
    return [
      {
        name,
        count,
        image,
        cover: image(1, 180),
        description: typeof file.description === "string" ? file.description : undefined,
      },
    ];
  });
}

// Fixed paragraph breaks keep page numbers stable across screen sizes and zoom levels.
export function textPages(text: string) {
  const pages: string[] = [];
  let page = "";
  for (const paragraph of text
    .replaceAll("\r", "")
    .trim()
    .split(/\n\s*\n/)) {
    let part = paragraph.trim().replaceAll(/(?<!\n)\n(?!\s)/g, " ");
    if (!part) continue;
    if (page && page.length + part.length > 1500) {
      pages.push(page);
      page = "";
    }
    while (part.length > 1800) {
      const space = part.lastIndexOf(" ", 1500);
      const end = space > 900 ? space : 1500;
      pages.push(part.slice(0, end));
      part = part.slice(end).trimStart();
    }
    page += (page ? "\n\n" : "") + part;
  }
  if (page) pages.push(page);
  return pages;
}

async function editions(source: Extract<ReadingSource, { kind: "scan" }>, signal: AbortSignal) {
  if (!source.work) return [source.id];
  // A work's first IA identifier can be a lending copy even when a public edition exists.
  const terms = [
    "openlibrary_work:" + source.work,
    "mediatype:texts",
    "imagecount:[1 TO *]",
    "-access-restricted-item:true",
  ];
  if (source.language && /^[a-z]{3}$/i.test(source.language))
    terms.push("language:" + source.language.toLowerCase());
  const params = new URLSearchParams({
    q: terms.join(" AND "),
    "fl[]": "identifier",
    "sort[]": "downloads desc",
    rows: "5",
    output: "json",
  });
  const data = await getJson<{ response?: { docs: { identifier: string }[] } }>(
    "https://archive.org/advancedsearch.php?" + params,
    { signal },
  ).catch(() => undefined);
  const ids = data?.response?.docs.map((row) => row.identifier) ?? [];
  return [...new Set([...ids, source.id])].filter((id) => archiveId.test(id));
}

export async function loadReading(source: ReadingSource, signal: AbortSignal, preferred?: string) {
  if (source.kind === "manga")
    return (await import("./mangadex")).mangaVolumes(
      source.id,
      source.title,
      source.alternate,
      signal,
    );
  if (source.kind === "text") {
    const response = await request("/api/gutenberg?id=" + source.id, { signal });
    const text = textPages(await response.text());
    if (text.length)
      return {
        edition: "pg" + source.id,
        volumes: [{ name: "Project Gutenberg", count: text.length, text }] as Volume[],
      };
  } else {
    const ids = await editions(source, signal);
    if (preferred && ids.includes(preferred)) ids.unshift(...ids.splice(ids.indexOf(preferred), 1));
    for (const id of ids.slice(0, 3)) {
      signal.throwIfAborted();
      const data = await getJson<Metadata>("https://archive.org/metadata/" + id, { signal }).catch(
        () => undefined,
      );
      if (!data) continue;
      const volumes = scanVolumes(id, data);
      if (volumes.length) return { edition: id, volumes };
    }
  }
  throw new ServiceError("No readable pages were found for this edition.");
}

// Backward navigation requests page zero until the scan's length is known.
export function expandArchiveScan(
  state: { volumes: Volume[]; volume: number; page: number },
  volumes: Volume[],
) {
  const expanded = state.volumes.slice();
  const target = expanded[state.volume];
  expanded.splice(
    state.volume,
    1,
    ...volumes.map((scan) => ({
      ...scan,
      name: volumes.length === 1 ? target.name : target.name + " · " + scanLabel(scan.name),
      origin: target.origin,
      archiveId: target.archiveScan,
    })),
  );
  const saved = target.resumeScan
    ? expanded.findIndex((v) => v.archiveId === target.archiveScan && v.name === target.resumeScan)
    : -1;
  const index =
    state.page === 0 ? state.volume + volumes.length - 1 : saved >= 0 ? saved : state.volume;
  const count = expanded[index].count;
  return {
    volumes: expanded,
    volume: index,
    page: state.page === 0 ? count : Math.min(state.page, count),
  };
}
