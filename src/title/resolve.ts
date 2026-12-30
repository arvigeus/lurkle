// Which title a page address names, from the item the link carried or a lookup.
import { archiveBookId } from "../lib/bookIds";
import * as v from "valibot";
import { itemPath, parseTitleSlug, titleSlug, type Book, type Title } from "../media";
import { Favorite } from "../schemas";
import type { Keys } from "../settings/services";
import type { TitleSpace } from "../spaces";

export type Resolved =
  | { kind: "found"; item: Title | Book }
  | { kind: "redirect"; path: string }
  | { kind: "missing"; message: string };

/** The item a card link put in the history entry, if it is valid and names this page. */
export function seedItem(
  state: unknown,
  space: TitleSpace,
  slug: string,
): Title | Book | undefined {
  let value = state;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return;
    }
  }
  const item = typeof value === "object" && value && "item" in value ? value.item : undefined;
  const parsed = v.safeParse(Favorite, item);
  if (!parsed.success) return;
  const found = parsed.output;
  if (found.kind === "book") return space === "books" && found.id === slug ? found : undefined;
  if (found.kind === "title" && found.space === space && titleSlug(found.ref) === slug)
    return found;
}

const missing = (message: string): Resolved => ({ kind: "missing", message });

/** Look a title up when no valid item came with the link. */
export async function resolveTitle(
  space: TitleSpace,
  slug: string,
  keys: Keys,
  signal: AbortSignal,
  language?: string,
): Promise<Resolved> {
  // Each catalog's code loads when a page needs it.
  if (space === "books") {
    if (slug.startsWith("appleaudio-")) {
      const details = await (
        await import("../sources/appleAudiobooks")
      ).appleAudioDetails(slug, signal);
      return details
        ? { kind: "found", item: details.book }
        : missing("Apple Books doesn’t list this audiobook.");
    }
    if (slug.startsWith("local-")) {
      const { loadBooks } = await import("../browse/localLibrary");
      const item = (await loadBooks()).find((book) => book.id === slug);
      return item ? { kind: "found", item } : missing("This book isn’t saved in this browser.");
    }
    if (/^manga-[1-9]\d*$/.test(slug)) {
      const manga = await (await import("../sources/anilist")).mangaDetails(slug, signal);
      return { kind: "found", item: manga.book };
    }
    const ref = archiveBookId(slug);
    if (ref) {
      const details = await (await import("../sources/archiveBooks")).archiveDetails(ref, signal);
      return details
        ? { kind: "found", item: details.book }
        : missing("Internet Archive doesn’t list this title.");
    }
    const { bookById, workOfEdition } = await import("../sources/openlibrary");
    if (/^OL\d+W$/.test(slug)) {
      const book = await bookById(slug, signal, language);
      return book ? { kind: "found", item: book } : missing("Open Library doesn’t list this book.");
    }
    if (/^OL\d+M$/.test(slug)) {
      const work = await workOfEdition("/books/" + slug, signal);
      return work
        ? { kind: "redirect", path: "/books/" + work }
        : missing("This edition belongs to no work.");
    }
    return missing("This address names no book.");
  }
  const ref = parseTitleSlug(slug, space);
  if (!ref) return missing("This address names no title.");
  let title: Title | undefined;
  switch (ref.source) {
    case "tmdb":
      if (!keys.tmdb)
        return missing("This title comes from TMDB. Add a TMDB key in Settings to open it.");
      title = await (
        await import("../sources/tmdb")
      ).tmdbTitleById(space, ref.id, keys.tmdb, signal);
      break;
    case "tvmaze":
      title = await (await import("../sources/tvmaze")).tvmazeTitle(ref.id, signal);
      break;
    case "anime":
      title = await (await import("../sources/anilist")).anilistTitle(ref.id, signal);
      break;
    case "imdb":
      title =
        (keys.tmdb
          ? await (await import("../sources/tmdb")).tmdbFind(ref.id, keys.tmdb, signal)
          : undefined) ??
        (await (await import("../sources/cinemeta")).cinemetaTitle(space, ref.id, signal)) ??
        (space === "series"
          ? await (await import("../sources/tvmaze")).tvmazeByImdb(ref.id, signal)
          : undefined);
      // The catalogs know an IMDb title by its own ID; this page keeps the address's.
      if (title?.space === space) title = { ...title, ref, imdbId: ref.id };
  }
  if (!title) return missing("No catalog lists this title.");
  // An anime film opened as a series, or the like, moves to its own space.
  if (title.space !== space) return { kind: "redirect", path: itemPath(title) };
  return { kind: "found", item: title };
}
