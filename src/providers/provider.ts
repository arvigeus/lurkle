import { systems } from "../games/systems";
// Providers are URL templates that say where a title can be watched or read.
import { standardEbooksId } from "../lib/bookIds";
import { ServiceError } from "../lib/http";
import { secure } from "../lib/url";

export const PROVIDER_SPACES = [
  "movies",
  "series",
  "anime",
  "animeMovies",
  "animeSeries",
  "books",
  "manga",
  "audiobooks",
  "comics",
  "periodicals",
  "music",
  "games",
] as const;
export type ProviderSpace = (typeof PROVIDER_SPACES)[number];
export const PROVIDER_SPACE_LABEL: Record<ProviderSpace, string> = {
  movies: "Movies",
  series: "Series",
  anime: "Anime",
  animeMovies: "Anime movies",
  animeSeries: "Anime series",
  books: "Books",
  manga: "Manga",
  audiobooks: "Audiobooks",
  comics: "Comics",
  periodicals: "Periodicals",
  music: "Music",
  games: "Games",
};

export const PROVIDER_MODES = ["link", "stream", "embed", "rom", "romm", "rommLocal"] as const;
export type ProviderMode = (typeof PROVIDER_MODES)[number];
function isReadingSpace(space: ProviderSpace) {
  return (
    space === "books" ||
    space === "manga" ||
    space === "comics" ||
    space === "periodicals" ||
    space === "audiobooks"
  );
}
export const canEmbed = (space: ProviderSpace) =>
  !isReadingSpace(space) && space !== "music" && space !== "games";
export const MODE_LABEL: Record<ProviderMode, string> = {
  link: "External link",
  stream: "Direct stream",
  rom: "Direct ROM",
  romm: "RomM",
  rommLocal: "RomM in Lurkle",
  embed: "Embedded player",
};

export interface Provider {
  space: ProviderSpace;
  name: string;
  mode: ProviderMode;
  /** Embedded pages are sandboxed unless explicitly disabled. */
  sandbox?: boolean;
  platforms?: string[];
  url: string;
}

/** Values a template can use. Missing ones make the template fail with a reason. */
export interface TemplateValues {
  title: string;
  id: string | number;
  series: boolean;
  imdbId?: string;
  tmdbId?: number;
  malId?: number;
  anilistId?: number;
  season?: number;
  episode?: number;
  isbn?: string;
  archiveId?: string;
  gutenbergId?: string;
  standardEbooksId?: string;
  artist?: string;
  year?: string;
  cleanTitle?: string;
  slug?: string;
  igdbSlug?: string;
  sha1?: string;
  crc32?: string;
  system?: string;
  core?: string;
  serial?: string;
  region?: string;
  language?: string;
}

const PLACEHOLDERS = [
  "title",
  "id",
  "imdbId",
  "tmdbId",
  "malId",
  "anilistId",
  "season",
  "episode",
  "isbn",
  "archiveId",
  "gutenbergId",
  "standardEbooksId",
  "artist",
  "year",
  "cleanTitle",
  "slug",
  "igdbSlug",
  "sha1",
  "crc32",
  "system",
  "core",
  "serial",
  "region",
  "language",
] as const satisfies readonly (keyof TemplateValues)[];
type Placeholder = (typeof PLACEHOLDERS)[number];
const isPlaceholder = (key: string): key is Placeholder =>
  (PLACEHOLDERS as readonly string[]).includes(key);

/**
 * Fill a template such as `https://example.org/{imdbId}` for one title.
 * `{kind:movie|tv}` picks the first word for movies and the second for series.
 */
export function resolveTemplate(template: string, values: TemplateValues): string {
  const url = template
    .trim()
    .replace(/\{kind:([^|{}]*)\|([^{}]*)\}/g, (_, movie: string, tv: string) =>
      values.series ? tv : movie,
    )
    .replace(/\{(\w+(?:\|\w+)*)\}/g, (_, expression: string) => {
      const keys = expression.split("|");
      if (!keys.every(isPlaceholder))
        throw new ServiceError(`{${expression}} contains an unknown placeholder.`);
      const key = keys.find((k) => values[k] != null && String(values[k]).trim());
      if (!key)
        throw new ServiceError(`This title has no ${expression}, which the provider needs.`);
      const value = values[key]!;
      if (key === "standardEbooksId") {
        if (typeof value !== "string" || !standardEbooksId.test(value))
          throw new ServiceError("Invalid Standard Ebooks ID.");
        return value;
      }
      return encodeURIComponent(value);
    });
  const resolved = !/[{}]/.test(url) && secure(url);
  if (!resolved) throw new ServiceError("The provider’s address isn’t a valid HTTPS URL.");
  return resolved;
}

// Fills every placeholder, to check that a template can resolve at all.
const SAMPLE: TemplateValues = {
  title: "Test",
  id: 1,
  series: false,
  imdbId: "tt1",
  tmdbId: 1,
  malId: 1,
  anilistId: 2,
  season: 1,
  episode: 1,
  isbn: "1",
  archiveId: "test",
  gutenbergId: "1",
  standardEbooksId: "author/title",
  artist: "Test",
};

export function isValidTemplate(template: string): boolean {
  try {
    resolveTemplate(template, SAMPLE);
    return true;
  } catch {
    return false;
  }
}

export const isRomM = (mode: ProviderMode) => mode === "romm" || mode === "rommLocal";
export function supportsMode(space: ProviderSpace, mode: ProviderMode) {
  if (space === "games") return mode === "link" || mode === "rom" || isRomM(mode);
  return mode === "link" || mode === "stream" || (mode === "embed" && canEmbed(space));
}

export function validProvider(p: Provider) {
  if (!supportsMode(p.space, p.mode)) return false;
  if (p.space !== "games") return !p.platforms && isValidTemplate(p.url);
  if (
    p.platforms &&
    (!p.platforms.length ||
      new Set(p.platforms).size !== p.platforms.length ||
      !p.platforms.every((name) => systems.some((system) => system.name === name)))
  )
    return false;
  if (isRomM(p.mode)) return !!secure(p.url) && !/[{}?#]/.test(p.url);
  try {
    resolveTemplate(p.url, {
      title: "Test",
      id: "1",
      series: false,
      year: "1990",
      cleanTitle: "Test",
      slug: "test",
      igdbSlug: "test",
      sha1: "1",
      crc32: "1",
      system: "gb",
      core: "gb",
      serial: "1",
      region: "US",
      language: "en",
    });
    return true;
  } catch {
    return false;
  }
}

const MEDIA_FILE = /\.(?:m3u8|mp4|webm|m4v|mov|mp3|m4a|aac|ogg|oga|opus|flac|wav)$/i;

/** Media files always play in Lurkle, whatever the provider's mode says. */
export function isDirectStream(mode: ProviderMode, url: string): boolean {
  return mode === "stream" || MEDIA_FILE.test(new URL(url).pathname);
}

export const isHlsUrl = (url: string) => /\.m3u8(?:$|[?#])/i.test(url);

const openLibrary: Provider = {
  space: "books",
  mode: "link",
  name: "Open Library",
  url: "https://openlibrary.org/works/{id}",
};
const gutenberg: Provider = {
  space: "books",
  mode: "link",
  name: "Project Gutenberg",
  url: "https://www.gutenberg.org/ebooks/{gutenbergId}",
};
const standardEbooks: Provider = {
  space: "books",
  mode: "link",
  name: "Standard Ebooks",
  url: "https://standardebooks.org/ebooks/{standardEbooksId}",
};

/** Search has free text only. Leave identifiers blank so {isbn|title} falls back to title. */
export function bookSearchUrl(provider: Provider, query: string) {
  const title = query.trim();
  if (!title || !isReadingSpace(provider.space) || provider.mode !== "link") return;
  try {
    const url = resolveTemplate(provider.url, { title, id: "", series: false });
    if (!isDirectStream(provider.mode, url)) return url;
  } catch {
    // A direct book link can require an ISBN, work ID or author.
    return undefined;
  }
}

export function bookSearchProviders(
  providers: Provider[],
  space: "books" | "manga" | "audiobooks" | "comics" | "periodicals" = "books",
) {
  const available = providers.filter(
    (p) =>
      p.space === space && /\{(?:\w+\|)*title(?:\|\w+)*\}/.test(p.url) && bookSearchUrl(p, "test"),
  );
  return combineProviders(available);
}

/** Built-in links stay out of saved provider lists. User labels take precedence. */
export function readingProviders(configured: Provider[], values: TemplateValues): Provider[] {
  const defaults = [openLibrary];
  if (values.gutenbergId) defaults.push(gutenberg);
  if (values.standardEbooksId) defaults.push(standardEbooks);
  return combineProviders(configured, defaults);
}

const providerKey = (p: Provider) =>
  JSON.stringify([p.space, p.mode, p.url, p.platforms?.toSorted()]);

/** Providers of all lists in order, without repeating one. */
export function combineProviders(...lists: readonly Provider[][]): Provider[] {
  const seen = new Set<string>();
  return lists.flat().filter((provider) => {
    const key = providerKey(provider);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const sameProvider = (a: Provider, b: Provider) => providerKey(a) === providerKey(b);
