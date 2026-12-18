// Addresses copied from other sites, such as IMDb's /title/tt0133093, mapped to
// the same thing in Lurkle. Replace the host with Lurkle's and the page opens.
import type { Keys } from "../settings/services";
import { anilistTitle } from "../sources/anilist";
import { isCinemetaSeries } from "../sources/cinemeta";
import { findBook, workOfEdition } from "../sources/openlibrary";
import { tmdbFind } from "../sources/tmdb";
import { itemPath } from "../media";

/** Where a foreign path leads. Unknown paths lead to Movies. */
export async function redirectPath(path: string, keys: Keys, signal: AbortSignal): Promise<string> {
  const parts = path.split("/").filter(Boolean);
  const [first = "", second = ""] = parts;
  const number = /^\d+$/.test(second) ? second : undefined;

  if (first === "title" && /^tt\d+$/.test(second)) {
    if (keys.tmdb) {
      const found = await tmdbFind(second, keys.tmdb, signal);
      if (found) return "/" + found.space + "/" + second;
    }
    return ((await isCinemetaSeries(second, signal)) ? "/series/" : "/movies/") + second;
  }
  if (first === "movie" && number) return "/movies/tmdb-" + number;
  if (first === "tv" && number) return "/series/tmdb-" + number;
  if (first === "shows" && number) return "/series/" + number;
  if (first === "anime" && number) {
    const title = await anilistTitle(Number(number), signal);
    return title ? itemPath(title) : "/movies?catalog=anime";
  }
  if (first === "works" && /^OL\d+W$/.test(second)) return "/books/" + second;
  if (
    (first === "books" && /^OL\d+M$/.test(second)) ||
    (first === "isbn" && /^[\dX-]{10,17}$/i.test(second))
  ) {
    const work = await workOfEdition("/" + first + "/" + second.replaceAll("-", ""), signal);
    return work ? "/books/" + work : "/books";
  }
  // Goodreads' /book/show/1234.Title and WorldCat's /title/… or /oclc/1234.
  const goodreads = first === "book" && second === "show" && /^(\d+)/.exec(parts[2] ?? "")?.[1];
  const oclc =
    (first === "oclc" || first === "title") && /^\d+$/.test(parts.at(-1) ?? "") && parts.at(-1);
  if (goodreads || oclc) {
    const book = await findBook(goodreads ? "id_goodreads:" + goodreads : "oclc:" + oclc, signal);
    return book ? itemPath(book) : "/books";
  }
  if (["watch", "playlist", "browse", "channel"].includes(first)) return "/music";
  return "/movies";
}
