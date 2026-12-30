import { type ArchiveShelf } from "../lib/bookIds";
import { getJson, ServiceError } from "../lib/http";
import { plainText } from "../lib/text";
import type { Book } from "../media";
import { PAGE_SIZE, type Page, type Filters } from "./types";

const api = "https://archive.org";
const collections = {
  audiobooks: "collection:librivoxaudio AND mediatype:audio",
  periodicals: "collection:magazine_rack AND mediatype:texts",
  comics: "collection:comics AND mediatype:texts",
};
interface Doc {
  identifier: string;
  title: string;
  creator?: string | string[];
  year?: number;
  description?: string | string[];
  subject?: string | string[];
}
function list(value?: string | string[]) {
  return Array.isArray(value) ? value : value ? [value] : [];
}

async function search(
  shelf: ArchiveShelf,
  terms: string[],
  page: number,
  order: string,
  signal: AbortSignal,
  detail = false,
) {
  const params = new URLSearchParams({
    q: [collections[shelf], "-access-restricted-item:true", ...terms].join(" AND "),
    output: "json",
    rows: String(detail ? 1 : PAGE_SIZE),
    page: String(page),
  });
  for (const field of [
    "identifier",
    "title",
    "creator",
    "year",
    ...(detail ? ["description", "subject"] : []),
  ])
    params.append("fl[]", field);
  if (order) params.append("sort[]", order);
  const data = await getJson<{ response?: { docs: Doc[]; numFound: number } }>(
    api + "/advancedsearch.php?" + params,
    { signal },
  );
  if (!data.response) throw new ServiceError("Internet Archive couldn’t run this search.");
  return data.response;
}

function book(shelf: ArchiveShelf, doc: Doc): Book {
  const link = api + "/details/" + doc.identifier;
  return {
    kind: "book",
    space: "books",
    id: shelf + "-" + doc.identifier,
    name: doc.title,
    author: list(doc.creator).join(", ") || undefined,
    year: doc.year ? String(doc.year) : undefined,
    art: api + "/services/img/" + doc.identifier,
    link,
    reader: link,
  };
}

export async function browseArchiveBooks(
  shelf: ArchiveShelf,
  query: string,
  page: number,
  filters: Filters,
  signal: AbortSignal,
  field?: string,
): Promise<Page<Book>> {
  const terms: string[] = [];
  const words = query.replaceAll(/[\\"]/g, " ").trim();
  if (words)
    terms.push((field === "title" || field === "creator" ? field + ":" : "") + '"' + words + '"');
  if (filters.minYear || filters.maxYear)
    terms.push(`year:[${filters.minYear || "*"} TO ${filters.maxYear || "*"}]`);
  const order =
    filters.sort === "newest"
      ? "date desc"
      : filters.sort === "oldest"
        ? "date asc"
        : words
          ? ""
          : "downloads desc";
  const { docs, numFound } = await search(shelf, terms, page, order, signal);
  return {
    items: docs
      .filter((d) => d.title && /^[\w-][\w.-]*$/.test(d.identifier))
      .map((d) => book(shelf, d)),
    next: page * PAGE_SIZE < Math.min(numFound, 10000) ? page + 1 : undefined,
  };
}

export async function archiveDetails(
  ref: { shelf: ArchiveShelf; identifier: string },
  signal: AbortSignal,
) {
  const { docs } = await search(
    ref.shelf,
    ['identifier:"' + ref.identifier + '"'],
    1,
    "",
    signal,
    true,
  );
  const doc = docs[0];
  if (!doc?.title || doc.identifier !== ref.identifier) return;
  return {
    book: book(ref.shelf, doc),
    overview: plainText(list(doc.description).join("\n")),
    genres: list(doc.subject).slice(0, 4),
    gallery: [],
  };
}
