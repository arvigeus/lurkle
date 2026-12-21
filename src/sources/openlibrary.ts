// Open Library: books, with an Internet Archive reader when a public scan exists.
import { archiveId, bestIsbn, gutenbergId, standardEbooksId } from "../lib/bookIds";
import { getJson } from "../lib/http";
import { plainText } from "../lib/text";
import type { Book } from "../media";
import { BOOK_SORTS } from "./genres";
import { PAGE_SIZE, type Filters, type Page, type Person } from "./types";

const API = "https://openlibrary.org";
const FIELDS = [
  "key,title,author_name,author_key,cover_i,first_publish_year,ia,isbn,ebook_access",
  "id_project_gutenberg,id_standard_ebooks,editions",
  "editions.language,editions.isbn,editions.ia,editions.id_project_gutenberg,editions.id_standard_ebooks",
].join(",");

interface Identifiers {
  ia?: string[];
  isbn?: string[];
  id_project_gutenberg?: string[];
  id_standard_ebooks?: string[];
}

interface Doc extends Identifiers {
  key: string;
  title: string;
  author_name?: string[];
  author_key?: string[];
  cover_i?: number;
  first_publish_year?: number;
  editions?: { docs?: (Identifiers & { language?: string[] })[] };
  ebook_access?: string;
}

const cover = (id: number | undefined, size: "M" | "L" = "M") =>
  id && id > 0 ? "https://covers.openlibrary.org/b/id/" + id + "-" + size + ".jpg" : undefined;

// Open Library ranks editions for the query. Work-level arrays mix translations.
export function bookIds(work: Doc, language?: string) {
  const matches =
    work.editions?.docs?.filter((e) => !language || e.language?.includes(language.toLowerCase())) ??
    [];
  const edition = matches[0];
  const fallback = language ? undefined : work;
  const ids = (key: keyof Identifiers) => [...(edition?.[key] || []), ...(fallback?.[key] || [])];
  const providerIds = (key: "id_project_gutenberg" | "id_standard_ebooks") =>
    language ? matches.flatMap((e) => e[key] ?? []) : ids(key);
  return {
    isbn: bestIsbn(edition?.isbn) ?? bestIsbn(fallback?.isbn),
    archiveId: ids("ia").find((id) => archiveId.test(id)),
    gutenbergId: providerIds("id_project_gutenberg").find((id) => gutenbergId.test(id)),
    standardEbooksId: providerIds("id_standard_ebooks").find((id) => standardEbooksId.test(id)),
  };
}

function book(x: Doc, language?: string): Book {
  const id = x.key.split("/").pop()!;
  return {
    kind: "book",
    space: "books",
    id,
    name: x.title,
    author: x.author_name?.[0],
    authorKey: x.author_key?.[0],
    year: x.first_publish_year ? String(x.first_publish_year) : undefined,
    language,
    ...bookIds(x, language),
    art: cover(x.cover_i),
    link: API + x.key,
    reader:
      x.ebook_access === "public" && x.ia?.length
        ? "https://archive.org/embed/" + encodeURIComponent(x.ia[0])
        : undefined,
  };
}

/** Open Library's search syntax for the query and filters; `archive` keeps public scans only. */
export function bookQuery(query: string, f: Filters, archive: boolean, field = ""): string {
  const text = query.trim();
  const scoped = text && ["title", "subject", "isbn"].includes(field);
  const terms = [
    scoped ? field + ':"' + text.replaceAll("\\", "\\\\").replaceAll('"', '\\"') + '"' : text,
  ];
  if (f.language) terms.push("language:" + f.language.toLowerCase());
  if (f.minYear || f.maxYear)
    terms.push(`first_publish_year:[${f.minYear || "*"} TO ${f.maxYear || "*"}]`);
  if (f.subject) terms.push(`subject:"${f.subject.replaceAll('"', "")}"`);
  // Something to show before any search.
  if (!terms.some(Boolean)) terms.push("subject:fantasy");
  if (archive) terms.push("ebook_access:public");
  return terms.filter(Boolean).join(" AND ");
}

export async function browseBooks(
  query: string,
  page: number,
  filters: Filters,
  archive: boolean,
  signal: AbortSignal,
  field?: string,
): Promise<Page<Book>> {
  const params = new URLSearchParams({
    q: bookQuery(query, filters, archive, field),
    fields: FIELDS,
    limit: String(PAGE_SIZE),
    page: String(page),
  });
  if (filters.sort && filters.sort in BOOK_SORTS) params.set("sort", filters.sort);
  const data = await getJson<{ docs: Doc[]; numFound?: number }>(API + "/search.json?" + params, {
    signal,
  });
  return {
    items: data.docs
      .filter((x) => /^\/works\/OL\d+W$/.test(x.key))
      .map((x) => book(x, filters.language)),
    next: page * PAGE_SIZE < (data.numFound ?? 0) ? page + 1 : undefined,
  };
}

/** The work that a search finds, such as `id_goodreads:3` or `key:/works/OL45804W`. */
export async function findBook(
  query: string,
  signal: AbortSignal,
  language?: string,
): Promise<Book | undefined> {
  const { docs } = await getJson<{ docs: Doc[] }>(
    API +
      "/search.json?limit=1&fields=" +
      FIELDS +
      "&q=" +
      encodeURIComponent(language ? query + " AND language:" + language.toLowerCase() : query),
    { signal },
  );
  const doc = docs[0];
  return doc && /^\/works\/OL\d+W$/.test(doc.key) ? book(doc, language) : undefined;
}

export const bookById = (id: string, signal: AbortSignal, language?: string) =>
  findBook("key:/works/" + id, signal, language);

// Search normally returns just one ranked edition. Restrict each lookup to
// editions carrying the missing identifier, since the two may be different.
export async function otherEditionIds(book: Book, signal: AbortSignal) {
  const language = book.language?.toLowerCase();
  if (!language || !/^[a-z]{3}$/.test(language)) return {};
  const key = "/works/" + book.id;
  async function lookup(field: "id_project_gutenberg" | "id_standard_ebooks") {
    const params = new URLSearchParams({
      q: "key:" + key + " AND language:" + language + " AND " + field + ":*",
      fields: "key,editions,editions.language,editions." + field,
      limit: "1",
    });
    const result = await getJson<{ docs: Doc[] }>(API + "/search.json?" + params, { signal }).catch(
      () => undefined,
    );
    const work = result?.docs.find((doc) => doc.key === key);
    return work && bookIds(work, language);
  }
  const [gut, standard] = await Promise.all([
    book.gutenbergId ? undefined : lookup("id_project_gutenberg"),
    book.standardEbooksId ? undefined : lookup("id_standard_ebooks"),
  ]);
  return { gutenbergId: gut?.gutenbergId, standardEbooksId: standard?.standardEbooksId };
}

/** The work of an edition path, such as /books/OL7353617M or /isbn/9780140328721. */
export async function workOfEdition(
  path: string,
  signal: AbortSignal,
): Promise<string | undefined> {
  const { works } = await getJson<{ works?: { key: string }[] }>(API + path + ".json", { signal });
  const key = works?.[0]?.key;
  return key && /^\/works\/OL\d+W$/.test(key) ? key.slice(7) : undefined;
}

type TextValue = string | { value: string } | undefined;
const text = (value: TextValue) => plainText(typeof value === "string" ? value : value?.value);

/** The large cover of a book, from the medium one search results carry. */
export const largeCover = (art: string | undefined) => art?.replace(/-M\.jpg$/, "-L.jpg");

/** An author's works, the most published first. */
export async function authorWorks(key: string, signal: AbortSignal): Promise<Book[]> {
  const params = new URLSearchParams({
    q: "author_key:" + key,
    fields: FIELDS,
    sort: "editions",
    limit: "60",
  });
  const { docs } = await getJson<{ docs: Doc[] }>(API + "/search.json?" + params, { signal });
  return docs.filter((x) => /^\/works\/OL\d+W$/.test(x.key)).map((x) => book(x));
}

export type BookDetails = Awaited<ReturnType<typeof bookDetails>>;

export async function bookDetails(id: string, signal: AbortSignal) {
  const x = await getJson<{ description?: TextValue; subjects?: string[]; covers?: number[] }>(
    API + "/works/" + id + ".json",
    { signal },
  );
  return {
    overview: text(x.description),
    genres: x.subjects?.slice(0, 4),
    gallery: (x.covers ?? []).flatMap((c) => cover(c, "L") ?? []).slice(0, 10),
  };
}

export async function bookAuthor(key: string, signal: AbortSignal) {
  const x = await getJson<{ name: string; bio?: TextValue; photos?: number[] }>(
    API + "/authors/" + key + ".json",
    { signal },
  );
  const photo = x.photos?.find((p) => p > 0);
  return {
    name: x.name,
    bio: text(x.bio),
    link: API + "/authors/" + key,
    art: photo ? "https://covers.openlibrary.org/a/id/" + photo + "-M.jpg" : undefined,
  };
}

export async function bookEditions(id: string, signal: AbortSignal): Promise<Person[]> {
  const { entries } = await getJson<{
    entries: {
      key: string;
      title: string;
      publish_date?: string;
      publishers?: string[];
      covers?: number[];
    }[];
  }>(API + "/works/" + id + "/editions.json?limit=40", { signal });
  return entries.map((x) => ({
    name: x.title,
    role: [x.publish_date, x.publishers?.[0]].filter(Boolean).join(" · ") || undefined,
    art: cover(x.covers?.[0]),
    link: API + x.key,
  }));
}

export interface AuthorResult {
  key: string;
  name: string;
  top_work?: string;
  birth_date?: string;
}

export async function searchAuthors(
  query: string,
  page: number,
  signal: AbortSignal,
): Promise<Page<AuthorResult>> {
  const params = new URLSearchParams({
    q: query,
    limit: String(PAGE_SIZE),
    offset: String((page - 1) * PAGE_SIZE),
  });
  const data = await getJson<{ docs: AuthorResult[]; numFound: number }>(
    API + "/search/authors.json?" + params,
    { signal },
  );
  return {
    items: data.docs.filter((a) => /^OL\d+A$/.test(a.key) && a.name),
    next: page * PAGE_SIZE < data.numFound ? page + 1 : undefined,
  };
}
