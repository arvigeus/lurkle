import { getJson } from "../lib/http";
import { archiveBookId } from "../lib/bookIds";
import type { Book, Chapter } from "../media";

interface ArchiveFile {
  name: string;
  source?: string;
  original?: string;
  title?: string;
  track?: string;
  disc?: string;
  length?: string;
  private?: string | boolean;
}
function numberOf(value?: string) {
  return Number.parseInt(value ?? "", 10) || 0;
}
function duration(value?: string) {
  const seconds = String(value ?? "")
    .split(":")
    .reduce((total, part) => total * 60 + Number(part), 0);
  return Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) : undefined;
}

export async function audiobookChapters(book: Book, signal: AbortSignal): Promise<Chapter[]> {
  const ref = archiveBookId(book.id);
  if (ref?.shelf !== "audiobooks") return [];
  const { result } = await getJson<{ result: ArchiveFile[] }>(
    "https://archive.org/metadata/" + ref.identifier + "/files",
    { signal },
  );
  // Derivatives point at their original. Keep one playable encoding per recording.
  const recordings = new Map<string, ArchiveFile>();
  for (const file of result) {
    if (
      !/\.mp3$/i.test(file.name) ||
      file.private === true ||
      file.private === "true" ||
      file.name.split("/").some((part) => !part || part === "." || part === "..")
    )
      continue;
    const key = file.original || file.name;
    const found = recordings.get(key);
    if (
      !found ||
      file.source === "original" ||
      (found.source !== "original" && /_64kb\.mp3$/i.test(found.name))
    )
      recordings.set(key, file);
  }
  const files = [...recordings.values()];
  const numbered = files.every((f) => /^\d+/.test(f.track ?? ""));
  files.sort(
    (a, b) =>
      numberOf(a.disc) - numberOf(b.disc) ||
      (numbered ? numberOf(a.track) - numberOf(b.track) : 0) ||
      a.name.localeCompare(b.name, "en", { numeric: true }),
  );
  return files.map((file, index) => ({
    kind: "chapter",
    space: "books",
    bookId: book.id,
    id: file.name,
    name:
      file.title?.trim() && file.title !== file.name.slice(0, -4)
        ? file.title.trim()
        : "Chapter " + (index + 1),
    artist: book.name,
    art: book.art,
    durationMs: duration(file.length),
    url:
      "https://archive.org/download/" +
      ref.identifier +
      "/" +
      file.name.split("/").map(encodeURIComponent).join("/"),
    nextId: files[index + 1]?.name,
  }));
}
