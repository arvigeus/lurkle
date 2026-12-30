import { describe, expect, it } from "vite-plus/test";
import { episodeTarget, matchesSpace, providerSpaceOf, templateValues } from "./title";
import example from "../../docs/example-providers.json?raw";
import { ServiceError } from "../lib/http";
import { isStale, REFRESH_INTERVAL } from "./list";
import { encodeBackup } from "../settings/backup";
import { EMPTY } from "../storage";
import { readProviders } from "./file";
import {
  bookSearchProviders,
  bookSearchUrl,
  combineProviders,
  isValidTemplate,
  isDirectStream,
  readingProviders,
  resolveTemplate,
  type Provider,
} from "./provider";

const values = { title: "The Matrix", id: 603, series: false, imdbId: "tt0133093", tmdbId: 603 };

describe("resolveTemplate", () => {
  it("fills placeholders, encoded", () => {
    expect(resolveTemplate("https://example.org/s?q={title}&i={imdbId}", values)).toBe(
      "https://example.org/s?q=The%20Matrix&i=tt0133093",
    );
  });

  it("picks the movie or series word", () => {
    const template = "https://example.org/{kind:movie|tv}/{tmdbId}";
    expect(resolveTemplate(template, values)).toBe("https://example.org/movie/603");
    expect(resolveTemplate(template, { ...values, series: true })).toBe(
      "https://example.org/tv/603",
    );
  });

  it("chooses the first nonblank value and validates even unused keys", () => {
    const template = "https://example.org/{isbn|title}";
    expect(resolveTemplate(template, { ...values, isbn: "  ", title: "A/B & C" })).toBe(
      "https://example.org/A%2FB%20%26%20C",
    );
    expect(resolveTemplate(template, { ...values, isbn: "080442957X" })).toBe(
      "https://example.org/080442957X",
    );
    expect(isValidTemplate("https://example.org/{title|unknown}")).toBe(false);
    expect(() => resolveTemplate("https://example.org/{isbn|archiveId}", values)).toThrow(
      ServiceError,
    );
  });

  it("preserves only safe Standard Ebooks paths", () => {
    const template = "https://example.org/{isbn|standardEbooksId|title}";
    expect(resolveTemplate(template, { ...values, standardEbooksId: "a/b/c" })).toBe(
      "https://example.org/a/b/c",
    );
    for (const standardEbooksId of ["a", "a//b", "../b", "a/%2f", "a/b?c", "a/b#c", "/a/b"]) {
      expect(() => resolveTemplate(template, { ...values, standardEbooksId })).toThrow(
        ServiceError,
      );
    }
  });

  it("names the missing value", () => {
    expect(() => resolveTemplate("https://example.org/{malId}", values)).toThrow(/no malId/);
  });

  it("refuses unknown placeholders", () => {
    expect(() => resolveTemplate("https://example.org/{secret}", values)).toThrow(ServiceError);
  });

  it("keeps a value from changing the host", () => {
    const url = resolveTemplate("https://example.org/{title}", {
      ...values,
      title: "@evil.example/x",
    });
    expect(new URL(url).hostname).toBe("example.org");
  });

  it.each([
    "http://example.org/{id}",
    "javascript:alert(1)//{id}",
    "https://user:pw@example.org/{id}",
    "{id}",
    "",
  ])("rejects the unsafe template %j", (template) => {
    expect(isValidTemplate(template)).toBe(false);
  });

  it("accepts every known placeholder", () => {
    expect(
      isValidTemplate(
        "https://example.org/{title}/{id}/{imdbId}/{tmdbId}/{malId}/{anilistId}/{season}/{episode}/{isbn}/{archiveId}/{gutenbergId}/{standardEbooksId}/{artist}",
      ),
    ).toBe(true);
  });
});

describe("isDirectStream", () => {
  it("plays streams and media files in place", () => {
    expect(isDirectStream("stream", "https://example.org/page")).toBe(true);
    expect(isDirectStream("link", "https://example.org/a/video.m3u8")).toBe(true);
    expect(isDirectStream("link", "https://example.org/song.MP3")).toBe(true);
  });

  it("opens other links in a new tab", () => {
    expect(isDirectStream("link", "https://example.org/watch?file=video.mp4")).toBe(false);
  });
});

const provider = (name: string, url = "https://example.org/{imdbId}"): Provider => ({
  space: "movies",
  name,
  mode: "link",
  url,
});

describe("provider lists", () => {
  it("reuses the last check across visits for one hour, even after a failed attempt", () => {
    const checked = 10 * REFRESH_INTERVAL;
    const list = { url: "https://example.org/list", providers: [], updated: checked, checked };
    expect(isStale(list, checked + REFRESH_INTERVAL - 1)).toBe(false);
    expect(isStale(list, checked + REFRESH_INTERVAL)).toBe(true);
    expect(isStale({ ...list, updated: 1, error: "Offline" }, checked + 1)).toBe(false);
  });
  it("combines lists without repeating a provider; the first one wins", () => {
    const combined = combineProviders(
      [provider("Mine")],
      [provider("Theirs"), provider("Other", "https://b.example/{id}")],
    );
    expect(combined.map((p) => p.name)).toEqual(["Mine", "Other"]);
  });

  it("accepts a providers-only backup as a hosted list", () => {
    const providers = [
      provider("A"),
      { ...provider("B", "https://b.example/{title}.m3u8"), mode: "stream" as const },
    ];
    expect(readProviders(encodeBackup({ ...EMPTY, providers }, ["providers"]))).toEqual(providers);
  });

  it("accepts embedded video players in lists and backups", () => {
    const provider: Provider = {
      space: "animeMovies",
      name: "Test",
      mode: "embed",
      url: "https://example.org/{malId}",
    };
    const text = encodeBackup({ ...EMPTY, providers: [provider] }, ["providers"]);
    expect(JSON.parse(text).providers[0]).toMatchObject({ mode: "External link", embed: true });
    expect(readProviders(text)).toEqual([provider]);
    expect(() => readProviders(text.replace("Anime movies", "Books"))).toThrow(/Provider 1/);
  });
  it("preserves explicit sandbox preferences in lists and backups", () => {
    const entry = {
      space: "Movies",
      name: "Example",
      url: "https://example.org/{title}",
      embed: true,
    };
    for (const sandbox of [true, false]) {
      const providers = readProviders(JSON.stringify([{ ...entry, sandbox }]));
      expect(providers[0]).toMatchObject({ mode: "embed", sandbox });
      const text = encodeBackup({ ...EMPTY, providers }, ["providers"]);
      expect(readProviders(text)).toEqual(providers);
    }
    expect(() => readProviders(JSON.stringify([{ ...entry, sandbox: "false" }]))).toThrow(
      /Provider 1/,
    );
  });
  it("opts in per provider, including when mode is omitted", () => {
    const entry = { space: "Series", name: "Example", url: "https://example.org/{episode}" };
    const list = readProviders(
      JSON.stringify([
        entry,
        { ...entry, embed: true },
        { ...entry, mode: "External link", embed: true },
        { ...entry, embed: false },
      ]),
    );
    expect(list.map((p) => p.mode)).toEqual(["link", "embed", "embed", "link"]);
    expect(() => readProviders(JSON.stringify([{ ...entry, embed: "true" }]))).toThrow(
      /Provider 1/,
    );
  });
  it("reads a bare array with labels and the default mode", () => {
    expect(
      readProviders(
        JSON.stringify([{ space: "Series", name: " S ", url: "https://s.example/{id}" }]),
      ),
    ).toEqual([{ space: "series", name: "S", mode: "link", url: "https://s.example/{id}" }]);
  });

  it.each([
    ["not JSON", "{", /JSON/],
    ["another format", JSON.stringify({ format: "other", providers: [] }), /known version/],
    [
      "a newer version",
      JSON.stringify({ format: "lurkle.providers", version: 2, providers: [] }),
      /known version/,
    ],
    ["no providers", "[]", /no providers/],
    [
      "an unknown space",
      JSON.stringify([{ space: "Podcasts", name: "x", url: "https://x.example/{id}" }]),
      /Provider 1/,
    ],
    [
      "an HTTP template",
      JSON.stringify([{ space: "Movies", name: "x", url: "http://x.example/{id}" }]),
      /Provider 1/,
    ],
  ])("refuses %s", (_, text, message) => {
    expect(() => readProviders(text)).toThrow(message);
  });

  it("refuses files over 1 MB before parsing", () => {
    expect(() => readProviders(" ".repeat(1_000_001))).toThrow(/1 MB/);
  });
});

describe("book search", () => {
  const search: Provider = {
    space: "books",
    mode: "link",
    name: "Library",
    url: "https://example.org/find?q={isbn|title}",
  };
  it("uses free text as the fallback and encodes the query only once", () => {
    expect(bookSearchUrl(search, "  A/B & C?  ")).toBe(
      "https://example.org/find?q=A%2FB%20%26%20C%3F",
    );
    expect(bookSearchUrl(search, "  ")).toBeUndefined();
  });
  it("only offers configured search templates, without duplicates or direct links", () => {
    expect(bookSearchProviders([])).toEqual([]);
    const options = bookSearchProviders([
      search,
      search,
      { ...search, space: "movies" },
      { ...search, mode: "stream" },
      ...["{id}", "{isbn}", "{title}/{artist}", "{title}.mp3", "static"].map((path) => ({
        ...search,
        url: "https://example.org/" + path,
      })),
    ]);
    expect(options).toEqual([search]);
  });
});

describe("readingProviders", () => {
  const book = { title: "Pride and Prejudice", id: "OL66554W", series: false };
  it("always links to the work and skips unavailable editions", () => {
    const links = readingProviders([], book);
    expect(links.map((p) => resolveTemplate(p.url, book))).toEqual([
      "https://openlibrary.org/works/OL66554W",
    ]);
  });

  it("links directly to known editions and preserves custom labels without duplicates", () => {
    const ids = {
      ...book,
      gutenbergId: "1342",
      standardEbooksId: "jane-austen/pride-and-prejudice",
    };
    const custom: Provider = {
      space: "books",
      mode: "link",
      name: "My Library",
      url: "https://openlibrary.org/works/{id}",
    };
    const links = readingProviders([custom], ids);
    expect(links.map((p) => p.name)).toEqual([
      "My Library",
      "Project Gutenberg",
      "Standard Ebooks",
    ]);
    expect(links.map((p) => resolveTemplate(p.url, ids))).toEqual([
      "https://openlibrary.org/works/OL66554W",
      "https://www.gutenberg.org/ebooks/1342",
      "https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice",
    ]);
  });
});

it("matches shared and specific anime providers and fills movie episode one", () => {
  const providers = readProviders(example);
  const movie = {
    kind: "title",
    space: "movies",
    name: "Example",
    ref: { source: "anime", id: 42 },
  } as const;
  const series = { ...movie, space: "series" } as const;
  for (const item of [movie, series]) {
    const applicable = providers.filter((p) => matchesSpace(p, providerSpaceOf(item)));
    expect(new Set(applicable.map((p) => p.space))).toEqual(
      new Set(["anime", item === movie ? "animeMovies" : "animeSeries"]),
    );
    expect(
      resolveTemplate(
        "https://example.org/{malId}/{episode}",
        templateValues(item, {}, { episode: 7 }),
      ),
    ).toBe("https://example.org/42/" + (item === movie ? 1 : 7));
  }
});

it("keeps manga readers separate from book searches and exposes the AniList ID", () => {
  const [reader] = readProviders(
    JSON.stringify([
      { space: "Manga", name: "Reader", url: "https://example.org/search?q={title}" },
    ]),
  );
  const manga = { kind: "book", space: "books", id: "manga-30002", name: "Berserk" } as const;
  expect(providerSpaceOf(manga)).toBe("manga");
  expect(templateValues(manga, {}, {}).anilistId).toBe(30002);
  expect(bookSearchProviders([reader!])).toEqual([]);
  expect(bookSearchProviders([reader!], "manga")).toEqual([reader]);
  expect(bookSearchUrl(reader!, "A & B")).toBe("https://example.org/search?q=A%20%26%20B");
});

it("defaults to the first compatible episode provider and honors explicit choices", () => {
  const title = {
    kind: "title",
    space: "series",
    ref: { source: "tmdb", id: 42 },
    name: "Example",
  } as const;
  const base: Provider = {
    space: "series",
    mode: "link",
    name: "First",
    url: "https://first.example/{tmdbId}/{season}/{episode}",
  };
  const alternate = {
    ...base,
    name: "Other",
    url: "https://other.example/{id}/{season}/{episode}",
  };
  const anime: Provider = {
    ...base,
    space: "anime",
    url: "https://anime.example/{malId}/{episode}",
  };
  const providers = [anime, { ...base, url: "https://missing.example/{imdbId}" }, base, alternate];
  const position = { season: 2, episode: 9 };
  expect(episodeTarget(title, {}, position, providers)?.url).toBe("https://first.example/42/2/9");
  expect(episodeTarget(title, {}, position, providers, alternate)?.url).toBe(
    "https://other.example/42/2/9",
  );
  expect(episodeTarget(title, {}, position, [anime])).toBeUndefined();
  expect(
    episodeTarget({ ...title, ref: { source: "imdb", id: "tt1234567" } }, {}, position, providers)
      ?.url,
  ).toBe("https://missing.example/tt1234567");
  const show = { ...title, ref: { source: "anime", id: 13 } } as const;
  expect(episodeTarget(show, {}, { season: 1, episode: 7 }, providers)?.url).toBe(
    "https://anime.example/13/7",
  );
  const specific: Provider = {
    ...anime,
    space: "animeSeries",
    url: "https://specific.example/{anilistId}/{episode}",
  };
  expect(
    episodeTarget(show, { anilistId: 12 }, { season: 1, episode: 1 }, [specific, anime])?.url,
  ).toBe("https://specific.example/12/1");
});
