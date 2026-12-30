import { getJson } from "../lib/http";
import { secure } from "../lib/url";
import { plainText } from "../lib/text";
import type { Filters, Page } from "./types";
import type { Book } from "../media";

interface StoreBook {
  id: number;
  name: string;
  author?: string;
  link?: string;
  date?: string;
  art?: string;
  description?: string;
}

export function appleAudioRef(id: string) {
  const match = /^appleaudio-([A-Z]{2})-([1-9]\d{0,15})$/.exec(id);
  return match ? { country: match[1], id: match[2] } : undefined;
}

function book(row: StoreBook, country: string): Book {
  return {
    kind: "book",
    space: "books",
    id: "appleaudio-" + country + "-" + row.id,
    name: row.name.replace(/\s+\((?:un)?abridged\)$/i, ""),
    author: row.author,
    art: secure(row.art),
    year: /^\d{4}-/.test(row.date ?? "") ? row.date!.slice(0, 4) : undefined,
    link: secure(row.link),
  };
}

async function searchAppleAudio(
  query: string,
  country: string,
  signal: AbortSignal,
  by?: string,
): Promise<Book[]> {
  const params = new URLSearchParams(query ? { q: query, country } : { chart: "1", country });
  if (query && (by === "title" || by === "author")) params.set("by", by);
  const rows = await getJson<StoreBook[]>("/api/audiobooks?" + params, { signal });
  // Some storefronts have no audiobook catalog. Keep the actual storefront in the ID.
  if (!rows.length && country !== "US") return searchAppleAudio(query, "US", signal, by);
  return rows.map((row) => book(row, country));
}

export async function appleAudioDetails(id: string, signal: AbortSignal) {
  const ref = appleAudioRef(id);
  if (!ref) return;
  const rows = await getJson<StoreBook[]>(
    "/api/audiobooks?" + new URLSearchParams({ country: ref.country, id: ref.id }),
    { signal },
  );
  const row = rows.find((entry) => String(entry.id) === ref.id);
  if (!row) return;
  return {
    book: book(row, ref.country),
    overview: plainText(row.description),
    genres: undefined,
    gallery: [],
  };
}

export async function browseAudiobooks(
  query: string,
  page: number,
  filters: Filters,
  signal: AbortSignal,
  country: string,
  field?: string,
): Promise<Page<Book>> {
  if (page !== 1) return { items: [] };
  const rows = await searchAppleAudio(
    query,
    country,
    signal,
    field === "creator" ? "author" : field,
  );
  const items = rows.filter(
    ({ year }) =>
      (!filters.minYear || (year && +year >= +filters.minYear)) &&
      (!filters.maxYear || (year && +year <= +filters.maxYear)),
  );
  if (filters.sort === "oldest" || filters.sort === "newest") {
    const order = filters.sort === "oldest" ? 1 : -1;
    items.sort((a, b) =>
      a.year && b.year ? order * (+a.year - +b.year) : Number(!!b.year) - Number(!!a.year),
    );
  }
  return { items };
}
