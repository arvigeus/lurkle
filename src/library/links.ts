// Links a person adds to one movie or series, such as a film that is free on
// YouTube. Unlike providers they are finished addresses, and belong to one title.
import { createSignal } from "solid-js";
import type * as v from "valibot";
import { ServiceError } from "../lib/http";
import { secure, siteName } from "../lib/url";
import { itemKey, type Title } from "../media";
import type { TitleLink as TitleLinkSchema } from "../schemas";
import { save } from "../storage";

export type TitleLink = v.InferOutput<typeof TitleLinkSchema>;

const sameId = (a: string | number | undefined, b: string | number | undefined) =>
  a != null && a !== "" && String(a) === String(b);

/**
 * Whether a link belongs to a title. Any shared ID will do, so a link follows its
 * title across catalogs, except for anime: one TMDB series can hold several
 * seasons that MyAnimeList lists apart.
 */
export function belongsTo(link: TitleLink, title: Title): boolean {
  if (link.space !== title.space) return false;
  if (link.malId || title.malId) return sameId(link.malId, title.malId);
  return (
    link.key === itemKey(title) ||
    sameId(link.tmdbId, title.tmdbId) ||
    sameId(link.imdbId, title.imdbId)
  );
}

/** A new link for a title, or an error that says what to fix. */
export function newLink(title: Title, address: string, name = ""): TitleLink {
  const url = secure(address.trim());
  if (!url) throw new ServiceError("Paste an HTTPS address, such as a YouTube link.");
  return {
    key: itemKey(title),
    space: title.space,
    title: title.name,
    imdbId: title.imdbId,
    tmdbId: title.tmdbId,
    malId: title.malId,
    name: name.trim() || siteName(url),
    url,
  };
}

export type Links = ReturnType<typeof createLinks>;

export function createLinks(initial: TitleLink[]) {
  const [all, setAll] = createSignal(initial);
  async function store(next: TitleLink[]) {
    await save("links", next);
    setAll(next);
  }
  return {
    all,
    /** Links of a title, oldest first. */
    of: (title: Title) => all().filter((link) => belongsTo(link, title)),
    async add(title: Title, link: TitleLink) {
      if (all().some((x) => belongsTo(x, title) && x.url === link.url))
        throw new ServiceError("This title already has that link.");
      await store([...all(), link]);
    },
    remove: (link: TitleLink) => store(all().filter((x) => x !== link)),
    reset: (links: TitleLink[]) => setAll(links),
  };
}
