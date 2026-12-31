// Links a person adds to one movie or series, such as a film that is free on
// YouTube. Unlike providers they are finished addresses, and belong to one title.
import { createSignal } from "solid-js";
import type * as v from "valibot";
import { ServiceError } from "../lib/http";
import { secure, siteName } from "../lib/url";
import { itemKey, type Title } from "../media";
import type { TitleLink as TitleLinkSchema } from "../schemas";
import { save, type SeriesPosition } from "../storage";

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
export function newLink(title: Title, address: string, name = "", at?: SeriesPosition): TitleLink {
  const url = secure(address.trim());
  if (!url) throw new ServiceError("Paste an HTTPS address, such as a YouTube link.");
  return {
    ...(at && { season: at.season, episode: at.episode }),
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

function sameScope(link: TitleLink, at?: Partial<SeriesPosition>) {
  return link.season === at?.season && link.episode === at?.episode;
}

export type Links = ReturnType<typeof createLinks>;

export function createLinks(initial: TitleLink[], subscribed: () => TitleLink[] = () => []) {
  const [all, setAll] = createSignal(initial);
  async function store(next: TitleLink[]) {
    await save("links", next);
    setAll(next);
  }
  return {
    all,
    remote: (link: TitleLink) => !all().includes(link),
    /** Omit the position for links to the whole title. */
    of: (title: Title, at?: SeriesPosition) => {
      const seen = new Set<string>();
      return [...all(), ...subscribed()].filter((link) => {
        if (!sameScope(link, at) || !belongsTo(link, title) || seen.has(link.url)) return false;
        seen.add(link.url);
        return true;
      });
    },
    async add(title: Title, link: TitleLink) {
      if (all().some((x) => sameScope(x, link) && belongsTo(x, title) && x.url === link.url))
        throw new ServiceError(
          link.episode === undefined
            ? "This title already has that link."
            : "This episode already has that link.",
        );
      await store([...all(), link]);
    },
    remove: (link: TitleLink) => store(all().filter((x) => x !== link)),
    reset: (links: TitleLink[]) => setAll(links),
  };
}
