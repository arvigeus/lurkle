// Shapes of the data Lurkle keeps in the browser and writes into backups. Every
// stored value passes through these on the way in, so a damaged or foreign value
// is dropped instead of reaching the interface.
import { validRecording } from "./lib/recording";
import { recordingKey } from "./media";
import * as v from "valibot";
import { archiveBookId, archiveId, bestIsbn, gutenbergId, standardEbooksId } from "./lib/bookIds";
import { appleAudioRef } from "./sources/appleAudiobooks";
import { secure, webLink } from "./lib/url";
import { validProvider, PROVIDER_SPACES, PROVIDER_MODES } from "./providers/provider";
import { layers, synthesizedCount } from "./playback/layers";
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
  id: v.pipe(
    v.string(),
    v.check(
      (id) =>
        /^(?:OL\d+W|subscription-[a-z0-9][a-z0-9_-]*|manga-[1-9]\d*|local-[a-f0-9-]{36})$/.test(
          id,
        ) ||
        !!archiveBookId(id) ||
        !!appleAudioRef(id),
    ),
  ),
  name: text,
  author: optionalText,
  authorKey: optionalText,
  romaji: optionalText,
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
    v.array(
      v.object({ url: webUrl, label: text, feed: optionalText, hls: v.optional(v.boolean()) }),
    ),
    v.minLength(1),
  ),
});

const Podcast = v.object({
  kind: v.literal("podcast"),
  space: v.literal("music"),
  id: v.pipe(text, v.regex(/^[1-9]\d{0,15}$/)),
  name: text,
  artist: optionalText,
  art: optionalText,
  link: optionalHttps,
});
const Episode = v.object({
  kind: v.literal("episode"),
  space: v.literal("music"),
  id: v.pipe(text, v.regex(/^\d+$/)),
  name: text,
  artist: optionalText,
  album: optionalText,
  durationMs: optionalNumber,
  art: optionalText,
  url: httpsUrl,
});
const recordingFields = {
  source: v.picklist(["commons", "freesound"]),
  id: positiveInteger,
  name: text,
  artist: text,
  license: text,
  url: httpsUrl,
  duration: v.number(),
} as const;
export const Recording = v.pipe(v.object(recordingFields), v.check(validRecording));
const OnlineLayer = v.pipe(
  v.object({ ...recordingFields, level: v.pipe(positiveInteger, v.maxValue(100)) }),
  v.check((clip) => validRecording(clip)),
);
export const AmbientPins = v.pipe(
  v.array(
    v.union([
      v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(synthesizedCount - 1)),
      Recording,
    ]),
  ),
  v.check(
    (pins) =>
      new Set(pins.map((pin) => (typeof pin === "number" ? String(pin) : recordingKey(pin))))
        .size === pins.length,
  ),
);
const Mix = v.pipe(
  v.object({
    online: v.optional(v.array(OnlineLayer)),
    kind: v.literal("mix"),
    space: v.literal("radio"),
    name: text,
    levels: v.pipe(
      v.array(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(100))),
      v.check((values) => values.length === 6 || values.length === layers.length),
      v.transform((values) => layers.map((_, i) => values[i] ?? 0)),
    ),
  }),
  v.check(
    ({ levels, online = [] }) =>
      (levels.some(Boolean) || online.length > 0) &&
      new Set(online.map(recordingKey)).size === online.length,
  ),
);
export const Concert = v.object({
  kind: v.literal("concert"),
  space: v.literal("music"),
  id: v.pipe(text, v.regex(/^(local-[\w-]+|archive-[\w-][\w.-]*)$/)),
  name: v.pipe(text, v.nonEmpty()),
  artist: optionalText,
  parts: v.pipe(v.array(v.object({ name: text, url: httpsUrl })), v.nonEmpty()),
});
export const Favorite = v.variant("kind", [
  Title,
  Book,
  Track,
  Broadcast,
  Podcast,
  Episode,
  Mix,
  Concert,
]);

export const TitleLink = v.pipe(
  v.object({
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
    season: v.optional(v.pipe(v.number(), v.safeInteger(), v.minValue(0))),
    episode: v.optional(positiveInteger),
  }),
  v.check(
    ({ space, season, episode }) =>
      (season === undefined && episode === undefined) ||
      (space === "series" && season !== undefined && episode !== undefined),
  ),
);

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
  ambientPins: v.optional(AmbientPins),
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
        id: v.union([
          v.pipe(text, v.uuid()),
          v.pipe(text, v.regex(/^(internetarcade|softwarelibrary_msdos_games):[\w-][\w.-]*$/)),
        ]),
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

const label = v.pipe(text, v.trim(), v.nonEmpty());
export const PeriodicalIssues = v.pipe(
  v.array(
    v.object({
      name: label,
      year: positiveInteger,
      url: httpsUrl,
      pdf: optionalHttps,
      description: optionalText,
      art: optionalHttps,
    }),
  ),
  v.nonEmpty(),
);
const issueFile = v.pipe(text, v.regex(/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.json$/));
export const CatalogFile = v.union([issueFile, httpsUrl]);
const Periodical = v.object({
  id: v.pipe(text, v.regex(/^[a-z0-9][a-z0-9_-]*$/)),
  name: label,
  source: label,
  art: optionalHttps,
  link: httpsUrl,
  years: v.optional(v.array(positiveInteger)),
  issues: v.union([PeriodicalIssues, CatalogFile]),
});

export const PeriodicalIndex = v.pipe(
  v.array(Periodical),
  v.check((rows) => new Set(rows.map((row) => row.id)).size === rows.length),
);
export const librarySections = {
  periodicals: v.optional(PeriodicalIndex),
  favorites: v.optional(v.array(Favorite)),
  links: v.optional(v.array(TitleLink)),
  games: v.optional(GameBookmarks),
};
export const ProviderList = v.object({
  ...librarySections,
  url: text,
  providers: v.array(Provider),
  updated: v.number(),
  checked: v.number(),
  error: optionalText,
});
