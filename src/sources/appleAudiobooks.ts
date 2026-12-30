import { getJson, ServiceError } from "../lib/http";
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

// Keep recent public records in this tab only. Apple search rows already include
// the description needed on the title page, unlike chart entries.
const recent = new Map<string, { country: string; expires: number; rows: StoreBook[] }>();
function prune() {
  for (const [key, value] of recent) if (value.expires <= Date.now()) recent.delete(key);
}
async function catalog(params: URLSearchParams, country: string, signal: AbortSignal) {
  signal.throwIfAborted();
  prune();
  const key = params.toString();
  const cached = recent.get(key);
  if (cached) return cached.rows;
  const rows = await getJson<StoreBook[]>("/api/audiobooks?" + key, { signal });
  signal.throwIfAborted();
  recent.set(key, { country, expires: Date.now() + 5 * 60_000, rows });
  if (recent.size > 24) recent.delete(recent.keys().next().value!);
  return rows;
}
function records(country: string) {
  prune();
  const items = new Map<string, StoreBook>();
  for (const page of recent.values()) {
    if (page.country !== country) continue;
    for (const row of page.rows) {
      const id = String(row.id);
      if (!items.get(id)?.description || row.description) items.set(id, row);
    }
  }
  return items;
}
function temporary(error: unknown) {
  return (
    error instanceof ServiceError &&
    (error.status === 429 || error.status === 502 || error.status === 503)
  );
}

async function searchAppleAudio(
  query: string,
  country: string,
  signal: AbortSignal,
  by?: string,
): Promise<Book[]> {
  const params = new URLSearchParams(query ? { q: query, country } : { chart: "1", country });
  if (query && (by === "title" || by === "author")) params.set("by", by);
  const rows = await catalog(params, country, signal);
  // Some storefronts have no audiobook catalog. Keep the actual storefront in the ID.
  if (!rows.length && country !== "US") return searchAppleAudio(query, "US", signal, by);
  return rows.map((row) => book(row, country));
}

export async function appleAudioDetails(id: string, signal: AbortSignal) {
  const ref = appleAudioRef(id);
  if (!ref) return;
  signal.throwIfAborted();
  let row = records(ref.country).get(ref.id);
  if (!row?.description) {
    try {
      const rows = await catalog(
        new URLSearchParams({ country: ref.country, id: ref.id }),
        ref.country,
        signal,
      );
      row = rows.find((entry) => String(entry.id) === ref.id) ?? row;
    } catch (error) {
      if (!row || !temporary(error)) throw error;
    }
  }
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
  notify?: (message: string) => void,
): Promise<Page<Book>> {
  if (page !== 1) return { items: [] };
  const term = query.trim().replace(/\s+/g, " ").toLowerCase();
  const by = field === "creator" ? "author" : field;
  let rows: Book[];
  try {
    rows = await searchAppleAudio(term, country, signal, by);
  } catch (error) {
    if (!temporary(error) || !term || signal.aborted) throw error;
    rows = [];
    for (const region of new Set([country, "US"])) {
      rows = [...records(region).values()]
        .filter((row) => {
          const text =
            by === "author"
              ? row.author
              : by === "title"
                ? row.name
                : [row.name, row.author].join(" ");
          return text?.toLowerCase().includes(term);
        })
        .map((row) => book(row, region));
      if (rows.length) break;
    }
    if (!rows.length) throw error;
    notify?.("Apple Books is temporarily unavailable. Showing matches from recent results.");
  }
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
