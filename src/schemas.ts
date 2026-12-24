// Shapes of the data Lurkle keeps in the browser and writes into backups. Every
// stored value passes through these on the way in, so a damaged or foreign value
// is dropped instead of reaching the interface.
import * as v from "valibot";
import { archiveId, bestIsbn, gutenbergId, standardEbooksId } from "./lib/bookIds";
import { secure, webLink } from "./lib/url";
import { validProvider, PROVIDER_SPACES, PROVIDER_MODES } from "./providers/provider";
import { SERVICES } from "./settings/services";
import { SPACES } from "./spaces";

const text = v.string();
const optionalText = v.optional(v.string());
const optionalNumber = v.optional(v.number());
const optionalTexts = v.optional(v.array(v.string()));
const positiveInteger = v.pipe(v.number(), v.safeInteger(), v.minValue(1));
// Links and embeds are HTTPS, except stations and their sites. Images stay plain
// text: <Art> loads only HTTPS ones.
const httpsUrl = v.pipe(
  v.string(),
  v.check((url) => secure(url) !== undefined),
);
const webUrl = v.pipe(
  v.string(),
  v.check((url) => webLink(url) !== undefined),
);
const optionalHttps = v.optional(httpsUrl);

const TitleRef = v.variant("source", [
  v.object({ source: v.literal("tmdb"), id: positiveInteger }),
  v.object({ source: v.literal("imdb"), id: v.pipe(v.string(), v.regex(/^tt\d+$/)) }),
  v.object({ source: v.literal("tvmaze"), id: positiveInteger }),
  v.object({ source: v.literal("anime"), id: positiveInteger }),
]);

const Title = v.object({
  kind: v.literal("title"),
  space: v.picklist(["movies", "series"]),
  ref: TitleRef,
  name: text,
  year: optionalText,
  art: optionalText,
  backdrop: optionalText,
  overview: optionalText,
  genres: optionalTexts,
  rating: optionalNumber,
  votes: optionalNumber,
  popularity: optionalNumber,
  countries: optionalTexts,
  episodeCount: optionalNumber,
  link: optionalHttps,
  imdbId: optionalText,
  tmdbId: optionalNumber,
  malId: optionalNumber,
  anilistId: optionalNumber,
});

const Book = v.object({
  kind: v.literal("book"),
  space: v.literal("books"),
  id: v.pipe(v.string(), v.regex(/^(?:OL\d+W|manga-[1-9]\d*|local-[a-f0-9-]{36})$/)),
  name: text,
  author: optionalText,
  authorKey: optionalText,
  year: optionalText,
  language: optionalText,
  isbn: v.optional(
    v.pipe(
      text,
      v.transform((value) => bestIsbn([value])),
    ),
  ),
  archiveId: v.optional(v.pipe(text, v.regex(archiveId))),
  gutenbergId: v.optional(v.pipe(text, v.regex(gutenbergId))),
  standardEbooksId: v.optional(v.pipe(text, v.regex(standardEbooksId))),
  art: optionalText,
  link: optionalHttps,
  reader: optionalHttps,
});

const Track = v.object({
  kind: v.literal("track"),
  space: v.literal("music"),
  videoId: v.pipe(v.string(), v.regex(/^[\w-]{11}$/)),
  name: text,
  artist: optionalText,
  album: optionalText,
  durationMs: optionalNumber,
  art: optionalText,
});

const Broadcast = v.object({
  kind: v.literal("broadcast"),
  space: v.picklist(["radio", "television"]),
  id: text,
  name: text,
  country: optionalText,
  details: text,
  art: optionalText,
  link: v.optional(webUrl),
  streams: v.pipe(
    v.array(v.object({ url: webUrl, label: text, hls: v.optional(v.boolean()) })),
    v.minLength(1),
  ),
});

export const Favorite = v.variant("kind", [Title, Book, Track, Broadcast]);

export const TitleLink = v.object({
  /** Key of the title in its catalog, from `itemKey`. */
  key: text,
  space: v.picklist(["movies", "series"]),
  /** For people reading an exported file. */
  title: text,
  imdbId: optionalText,
  tmdbId: optionalNumber,
  malId: optionalNumber,
  name: text,
  url: httpsUrl,
});

export const Provider = v.pipe(
  v.object({
    space: v.picklist(PROVIDER_SPACES),
    name: text,
    mode: v.picklist(PROVIDER_MODES),
    sandbox: v.optional(v.boolean()),
    platforms: v.optional(v.array(v.string())),
    url: v.string(),
  }),
  v.check(validProvider),
);

// Optional values make every key optional in the inferred type, as at runtime.
export const Keys = v.record(v.picklist(SERVICES.map(({ key }) => key)), v.optional(v.string()));

export const Settings = v.object({
  keys: Keys,
  region: v.pipe(v.string(), v.regex(/^[A-Z]{2}$/)),
  playlist: v.string(),
  videoVisible: v.boolean(),
  shuffle: v.optional(v.boolean(), false),
  repeat: v.optional(v.boolean(), false),
});

export const ProviderList = v.object({
  url: text,
  providers: v.array(Provider),
  updated: v.number(),
  checked: v.number(),
  error: optionalText,
});

/** The last address of each space, such as "?genre=Drama", for its link in the header. */
export const Remembered = v.record(v.picklist(SPACES), v.optional(v.string()));

const gameDetails = {
  title: v.pipe(text, v.trim(), v.nonEmpty()),
  art: optionalHttps,
};
export const GameBookmarks = v.pipe(
  v.array(
    v.union([
      v.object({
        ...gameDetails,
        id: v.pipe(text, v.uuid()),
        system: v.literal("Web"),
        icon: optionalHttps,
        description: optionalText,
        url: httpsUrl,
        favorite: v.optional(v.boolean()),
      }),
      v.object({
        ...gameDetails,
        id: v.pipe(text, v.regex(/^[0-9a-f]{40}$/)),
        system: v.pipe(
          text,
          v.nonEmpty(),
          v.check((value) => value !== "Web"),
        ),
        favorite: v.literal(true),
      }),
    ]),
  ),
  v.check((games) => new Set(games.map((game) => game.id)).size === games.length),
);
