import { archiveBookId, archiveId } from "../lib/bookIds";
import { getJson } from "../lib/http";
import type { ReadingPosition } from "../storage";
import type { Book } from "../media";
import { loadReading, scanLabel, type Volume } from "./reading";

type Unit = "Chapter" | "Issue" | "Volume" | "Month";
interface Part {
  unit: Unit;
  number: number;
}
export interface ArchivePart extends Part {
  id: string;
  title: string;
}
const normalize = (name: string) =>
  name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

// Require the entire title to match. A subtitle, range or second number can
// indicate a different series, collected edition or numbering system.
function parseTitle(name: string) {
  // Archive items often append publisher and country tags to a dated issue.
  // Match YYYYMM scan names too, without assuming a monthly publication schedule.
  const date =
    /^(.+?)[\s_]+\(?(18\d\d|19\d\d|20\d\d)[-_]?(0[1-9]|1[0-2])\)?(?:\s*\([^()]+\))*$/u.exec(
      name.trim(),
    );
  if (date)
    return {
      series: date[1],
      unit: "Month" as const,
      number: Number(date[2] + date[3]),
      explicit: true,
    };
  name = name.replace(/\s+\((?:18|19|20)\d{2}\)$/, "");
  const match =
    /^(.+?)[\s_-]+(?:(chapter|ch|issue|no|vol(?:ume)?|v)\.?\s*)?#?\s*(\d{1,4}(?:\.\d+)?)$/i.exec(
      name.trim(),
    );
  if (!match) return;
  const number = Number(match[3]);
  const label = match[2]?.toLowerCase();
  if (!label && number >= 1800 && number <= 2200) return;
  const unit: Unit = label?.startsWith("ch")
    ? "Chapter"
    : label?.startsWith("v")
      ? "Volume"
      : "Issue";
  return { series: match[1], unit, number, explicit: !!label || name.includes("#") };
}

export function seriesTitle(book: Book) {
  const parsed = parseTitle(book.name);
  return archiveBookId(book.id) && parsed?.explicit ? parsed.series : book.name;
}

export async function discoverArchive(book: Book, signal: AbortSignal, englishOnly = false) {
  const names = [
    ...new Set(
      [seriesTitle(book), book.romaji]
        .filter((s): s is string => !!s)
        .map(normalize)
        .filter((s) => s.length >= 3),
    ),
  ];
  const parts = new Map<string, ArchivePart>();
  if (!names.length) return [];
  const current = archiveBookId(book.id)?.identifier;
  const params = new URLSearchParams({
    q:
      (englishOnly ? "language:eng AND " : "") +
      "mediatype:texts AND -access-restricted-item:true AND imagecount:[1 TO *] AND (" +
      names.map((name) => 'title:"' + name + '"').join(" OR ") +
      ")",
    output: "json",
    rows: "200",
    "sort[]": "downloads desc",
  });
  params.append("fl[]", "identifier");
  params.append("fl[]", "title");
  for (let page = 1; page <= 5; page++) {
    params.set("page", String(page));
    const { response } = await getJson<{
      response: { numFound: number; docs: { identifier: string; title: string }[] };
    }>("https://archive.org/advancedsearch.php?" + params, { signal });
    for (const { identifier: id, title } of response.docs) {
      if (
        typeof id !== "string" ||
        id === current ||
        !archiveId.test(id) ||
        typeof title !== "string"
      )
        continue;
      const parsed = parseTitle(title);
      if (!parsed || !names.includes(normalize(parsed.series))) continue;
      const { unit, number } = parsed;
      if (book.id.startsWith("manga-") && (unit === "Issue" || unit === "Month")) continue;
      const key = unit + number;
      if (!parts.has(key)) parts.set(key, { unit, number, id, title });
    }
    if (!response.docs.length || page * 200 >= response.numFound) break;
  }
  return [...parts.values()].sort((a, b) => a.unit.localeCompare(b.unit) || a.number - b.number);
}

type Row = Pick<Volume, "name" | "chapterNumber">;
function rowPart(book: Book, row: Row): Part | undefined {
  if (book.id.startsWith("manga-"))
    return row.chapterNumber === undefined
      ? undefined
      : { unit: "Chapter", number: row.chapterNumber };
  const name = scanLabel(row.name.split("/").at(-1) ?? row.name);
  const parsed = parseTitle(name);
  if (parsed && normalize(parsed.series) === normalize(seriesTitle(book))) return parsed;
  const date = /^((?:18|19|20)\d{2})[-_ ]?(0[1-9]|1[0-2])$/.exec(name);
  if (date) return { unit: "Month", number: Number(date[1] + date[2]) };
  const match = /^(?:(vol(?:ume)?|v|issue|no)\.?\s*)?#?(\d{1,4})(?:\s+[–—-]\s+.*)?$/i.exec(name);
  if (match && Number(match[2]) < 1800)
    return {
      unit: match[1]?.toLowerCase().startsWith("v") ? "Volume" : "Issue",
      number: Number(match[2]),
    };
}

function titlePart(book: Book) {
  const title = archiveBookId(book.id) && parseTitle(book.name);
  return title?.explicit ? title : undefined;
}

export function knownParts(book: Book, rows: Row[]): Part[] {
  return [titlePart(book), ...rows.map((row) => rowPart(book, row))].filter(
    (part): part is Part => !!part,
  );
}

// Keep unnumbered extras with their preceding release. Don't reorder runs
// that restart numbering, or interleave whole volumes with chapters.
export function mergeParts<T extends Row>(
  book: Book,
  rows: T[],
  found: ArchivePart[],
  total?: number,
) {
  const { extra, missing } = supplements(knownParts(book, rows), found, total);
  const additionsByUnit = [
    ...extra,
    ...missing.map((part) => ({ ...part, search: part.unit + " " + part.number })),
  ];
  const entries: { row: T | (typeof additionsByUnit)[number]; part?: Part }[] = rows.map((row) => ({
    row,
    part: rowPart(book, row) ?? (rows.length === 1 ? titlePart(book) : undefined),
  }));
  const units = [
    ...new Set([...entries.map((e) => e.part?.unit), ...additionsByUnit.map((p) => p.unit)]),
  ];
  for (const unit of units) {
    if (!unit) continue;
    const additions = additionsByUnit
      .filter((item) => item.unit === unit)
      .sort((a, b) => a.number - b.number);
    if (!additions.length) continue;
    const numbered = entries.filter((entry) => entry.part?.unit === unit);
    const unique = new Set(numbered.map((e) => e.part?.number)).size === numbered.length;
    if (unique && numbered.length === entries.length) {
      entries.push(...additions.map((item) => ({ row: item, part: item })));
      entries.sort((a, b) => a.part!.number - b.part!.number);
      continue;
    }
    for (const item of additions) {
      const next = unique
        ? entries.findIndex(({ part }) => part?.unit === unit && part.number > item.number)
        : -1;
      const last = entries.findLastIndex(({ part }) => part?.unit === unit);
      const position = next >= 0 ? next : last < 0 ? entries.length : last + 1;
      entries.splice(position, 0, { row: item, part: item });
    }
  }
  const ordered = entries.map((entry) => entry.row);
  // Search rows are selectable in the list but have no pages in the reader.
  return {
    rows: ordered,
    readable: ordered.filter((row): row is T | ArchivePart => "name" in row || "id" in row),
  };
}

export function supplements(known: Part[], found: ArchivePart[], total?: number) {
  const keys = new Set(known.map((p) => p.unit + p.number));
  const extra = found.filter((item) => {
    const key = item.unit + item.number;
    if (keys.has(key)) return false;
    keys.add(key);
    return true;
  });
  const missing: Part[] = [];
  for (const unit of ["Chapter", "Issue", "Volume"] as const) {
    const numbers = known
      .filter((p) => p.unit === unit && Number.isInteger(p.number) && p.number > 0)
      .map((p) => p.number);
    const seen = new Set(numbers);
    // Repeated chapter numbers may restart in each volume.
    if (unit === "Chapter" && seen.size !== numbers.length) continue;
    const count =
      unit === "Chapter" && total && Number.isSafeInteger(total) && total > 0 && total <= 5000
        ? total
        : 0;
    if (unit !== "Chapter" && seen.size) {
      for (const item of extra)
        if (item.unit === unit && Number.isInteger(item.number)) numbers.push(item.number);
    }
    if (!count && numbers.length < 2 && !(unit === "Chapter" && seen.size)) continue;
    const start = unit === "Chapter" ? 1 : Math.min(...numbers);
    const end = Math.max(count, ...numbers);
    if (end - start > 5000) continue;
    for (const item of extra) if (item.unit === unit) seen.add(item.number);
    for (let number = start; number <= end; number++)
      if (!seen.has(number)) missing.push({ unit, number });
  }
  return { extra, missing };
}

/** Never silently substitute a whole volume or an ambiguous multi-scan item. */
export async function archiveChapter(book: Book, number: number, signal: AbortSignal) {
  const matches = await discoverArchive(book, signal, true);
  const match = matches.find((p) => p.unit === "Chapter" && p.number === number);
  if (!match) return;
  const { volumes } = await loadReading({ kind: "scan", id: match.id }, signal);
  if (volumes.length !== 1 || !volumes[0].image) return;
  return {
    image: volumes[0].image,
    count: volumes[0].count,
    origin: "https://archive.org/details/" + match.id,
  };
}

type Release = Pick<Volume, "name" | "chapter"> | ArchivePart;
export function lastOpenedIndex(rows: Release[], saved?: ReadingPosition) {
  if (!saved) return -1;
  const exact = rows.findIndex((row) =>
    "name" in row
      ? !!saved.chapter && row.chapter === saved.chapter
      : !!saved.archiveId && row.id === saved.archiveId,
  );
  if (exact >= 0) return exact;
  return rows.findIndex((row) => ("name" in row ? row.name : row.title) === saved.volume);
}

export function resumeIndex(rows: Release[], saved?: ReadingPosition) {
  return rows.length ? Math.max(0, lastOpenedIndex(rows, saved)) : -1;
}
