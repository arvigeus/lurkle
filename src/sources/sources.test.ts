import { staffFacts } from "./staffProfile";
import { describe, expect, it } from "vite-plus/test";
import { staffCredits } from "./anilist";
import { filmography } from "./tmdb";
import type { Broadcast, Title } from "../media";
import { kitsuIdOf, mergeEpisodes } from "./animeEpisodes";
import { filterTitles } from "./filmFilters";
import { bookQuery } from "./openlibrary";
import { absorbStation, station, stationGroup } from "./radiobrowser";
import { mergeRatings, parseScore, rating } from "./ratings";
import { tmdbListPath } from "./tmdb";
import { articleText } from "./wikipedia";

const film = (name: string, extra: Partial<Title> = {}): Title => ({
  kind: "title",
  space: "movies",
  ref: { source: "imdb", id: "tt" + name.length },
  name,
  ...extra,
});

describe("filterTitles", () => {
  const rows = [
    film("Old", { year: "1990", rating: 8, genres: ["Drama"], votes: 10 }),
    film("New", { year: "2020", rating: 6, genres: ["Comedy"], votes: 900 }),
    film("Unknown"),
  ];

  it("drops rows without a value for an active filter", () => {
    expect(filterTitles(rows, { minYear: "1980" }).map((x) => x.name)).toEqual(["Old", "New"]);
    expect(filterTitles(rows, { genre: "Drama" }).map((x) => x.name)).toEqual(["Old"]);
  });

  it("sorts by the chosen order and leaves unknown orders alone", () => {
    expect(filterTitles(rows, { sort: "oldest", minYear: "1" }).map((x) => x.name)).toEqual([
      "Old",
      "New",
    ]);
    expect(filterTitles(rows, { sort: "votes" }).map((x) => x.name)).toEqual([
      "New",
      "Old",
      "Unknown",
    ]);
    expect(filterTitles(rows, { sort: "toString" }).map((x) => x.name)).toEqual([
      "Old",
      "New",
      "Unknown",
    ]);
  });
});

describe("tmdbListPath", () => {
  it("searches when there is a query, ignoring filters TMDB search can't apply", () => {
    expect(tmdbListPath("movies", "matrix", 2, { genre: "Drama" })).toBe(
      "search/movie?include_adult=false&page=2&query=matrix",
    );
  });

  it("maps filters onto discover parameters", () => {
    const params = new URLSearchParams(
      tmdbListPath("series", "", 1, {
        sort: "newest",
        genre: "Drama",
        country: "bg",
        minYear: "2000",
        service: "8",
        region: "BG",
      }).split("?")[1],
    );
    expect(params.get("sort_by")).toBe("first_air_date.desc");
    expect(params.get("with_genres")).toBe("18");
    expect(params.get("with_origin_country")).toBe("BG");
    expect(params.get("first_air_date.gte")).toBe("2000-01-01");
    expect(params.get("watch_region")).toBe("BG");
  });

  it("ignores a genre of another catalog", () => {
    expect(tmdbListPath("movies", "", 1, { genre: "Nope" })).not.toContain("with_genres");
  });
});

describe("bookQuery", () => {
  it("shows fantasy before any search, public scans only in the archive", () => {
    expect(bookQuery("  ", {}, false)).toBe("subject:fantasy");
    expect(bookQuery("  ", {}, true)).toBe("subject:fantasy AND ebook_access:public");
  });

  it("joins the query and filters, keeping quotes out of the subject", () => {
    expect(bookQuery("fox", { minYear: "1900", subject: 'a "b"' }, true)).toBe(
      'fox AND first_publish_year:[1900 TO *] AND subject:"a b" AND ebook_access:public',
    );
  });
});

describe("ratings", () => {
  it.each<[string | number, number | undefined]>([
    ["7.9/10", 79],
    ["94%", 94],
    ["74/100", 74],
    [7.9, 79],
    [85, 85],
    ["N/A", undefined],
    ["7/0", undefined],
  ])("reads %j as %j out of 100", (value, score) => {
    expect(parseScore(value)).toBe(score);
  });

  it("recognises site names in their many spellings", () => {
    expect(rating("Internet Movie Database", "7.9/10")?.site).toBe("imdb");
    expect(rating("Rotten Tomatoes", "94%")).toEqual({ site: "rt", value: "94%", score: 94 });
    expect(rating("Unknown site", "5/10")).toBeUndefined();
    expect(rating("imdb", "0/10")).toBeUndefined();
  });

  it("keeps the first rating of each site, in display order", () => {
    const merged = mergeRatings(
      [rating("metacritic", 70), rating("imdb", 8)],
      [rating("imdb", 2), undefined],
    );
    expect(merged.map((r) => [r.site, r.value])).toEqual([
      ["imdb", "8.0"],
      ["metacritic", "70"],
    ]);
  });
});

describe("articleText", () => {
  it("keeps paragraphs and drops references, tables and headings", () => {
    const html =
      "<h2>Plot</h2><p>Neo wakes<sup>[1]</sup> up.</p><table><tr><td>x</td></tr></table><p>He &amp; Trinity flee.</p>";
    expect(articleText(html)).toBe("Neo wakes up.\n\nHe & Trinity flee.");
  });

  it("leaves no markup behind for script-like input", () => {
    expect(articleText("<p><img src=x onerror=alert(1)>Hi</p>")).toBe("Hi");
  });
});

const entry = (extra: Record<string, unknown>) => ({
  stationuuid: "u1",
  name: "Radio One",
  url: "https://stream.example/one.mp3",
  homepage: "https://www.radio.example/",
  countrycode: "BG",
  codec: "MP3",
  bitrate: 128,
  ...extra,
});

describe("stations", () => {
  it("groups variants by country, normalised name and site", () => {
    expect(stationGroup(entry({ name: "Radio  One!" }))).toBe(
      stationGroup(entry({ name: "radio one" })),
    );
    expect(stationGroup(entry({}))).not.toBe(stationGroup(entry({ countrycode: "RO" })));
  });

  it("keeps HTTP stations, marked, and drops other schemes", () => {
    expect(station(entry({ url: "http://stream.example/one.mp3" }))?.streams[0]?.label).toBe(
      "MP3 · 128 kbps · HTTP",
    );
    expect(station(entry({ url: "rtsp://stream.example/one" }))).toBeUndefined();
  });

  it("prefers the HTTPS address of an entry that has both", () => {
    const x = station(
      entry({ url: "http://stream.example/one.mp3", url_resolved: "https://cdn.example/one.mp3" }),
    );
    expect(x?.streams[0]?.url).toBe("https://cdn.example/one.mp3");
  });

  it("orders HTTPS streams before HTTP ones of any bitrate", () => {
    const first = station(entry({ url: "http://stream.example/hi.mp3", bitrate: 320 }));
    const second = station(entry({ stationuuid: "u2", url: "https://stream.example/lo.mp3" }));
    if (!first || !second) throw new Error("fixture");
    const merged = absorbStation([first], second);
    expect(merged?.[0]?.streams.map((s) => s.url)).toEqual([
      "https://stream.example/lo.mp3",
      "http://stream.example/hi.mp3",
    ]);
  });

  it("labels a stream without a known bitrate by its codec alone", () => {
    expect(station(entry({ bitrate: 0 }))?.streams[0]?.label).toBe("MP3");
    expect(station(entry({ codec: "", bitrate: 0 }))?.streams[0]?.label).toBe("Stream");
  });

  it("folds a variant into its station, best bitrate first", () => {
    const first = station(entry({}));
    const second = station(
      entry({ stationuuid: "u2", url: "https://stream.example/one-hi.mp3", bitrate: 320 }),
    );
    if (!first || !second) throw new Error("fixture");
    const items: Broadcast[] = [first];
    const merged = absorbStation(items, second);
    expect(merged?.[0]?.streams.map((s) => s.label)).toEqual(["MP3 · 320 kbps", "MP3 · 128 kbps"]);
    expect(absorbStation(merged ?? [], second)).toBe(merged);
    expect(absorbStation([], second)).toBeUndefined();
  });
});

describe("anime episodes", () => {
  const sources = ["https://myanimelist.net/anime/5114/x", "https://kitsu.app/anime/3936"];

  it("uses Kitsu only when the mapping is unambiguous and confirmed", () => {
    expect(kitsuIdOf(sources, 5114)).toBe("3936");
    expect(kitsuIdOf([...sources, "https://kitsu.io/anime/1"], 5114)).toBeUndefined();
    expect(kitsuIdOf(sources, 1)).toBeUndefined();
  });

  it("fills numbered episodes and leaves duplicated numbers plain", () => {
    const merged = mergeEpisodes(
      [
        { number: 1, title_en_us: "One" },
        { number: 2, title_en_us: "Two" },
        { number: 2, title_en_us: "Two again" },
        { number: 0, title_en_us: "Zero" },
      ],
      3,
    );
    expect(merged.map((e) => [e.number, e.name])).toEqual([
      [1, "One"],
      [2, undefined],
      [3, undefined],
    ]);
  });
});

it("sorts acting and crew credits by full date and keeps undated work last", () => {
  const cast = [
    { id: 1, media_type: "movie", character: "Peter", release_date: "2025-01-01" },
    { id: 2, media_type: "movie" },
  ];
  const crew = [{ id: 3, media_type: "tv", job: "Director", first_air_date: "2025-11-01" }];
  const credits = filmography(cast, crew);
  expect(credits.map((c) => c.title.tmdbId)).toEqual([3, 1, 2]);
  expect(credits[1]).toMatchObject({ job: "Actor", character: "Peter" });
  expect(credits[0].job).toBe("Director");
});

describe("AniList staff credits", () => {
  const node = {
    id: 1,
    idMal: 123,
    title: { english: null, romaji: "Example" },
    format: "TV",
    startDate: { year: 2023, month: 4, day: 2 },
  };
  it("keeps voice characters and production jobs separate on the same title", () => {
    const credits = staffCredits(
      [{ node, characters: [{ name: { full: "A" } }, { name: { full: "B" } }] }],
      [{ node, staffRole: "Director" }],
    );
    expect(credits).toMatchObject([
      {
        job: "Voice actor",
        character: "A / B",
        date: 20230402,
        title: { space: "series", ref: { source: "anime", id: 123 } },
      },
      { job: "Director" },
    ]);
  });
  it("keeps films and skips adult or unavailable titles", () => {
    const credits = staffCredits(
      [],
      [
        { node: null },
        { node: { ...node, idMal: null } },
        { node: { ...node, isAdult: true } },
        { node: { ...node, format: "MOVIE" }, staffRole: "Producer" },
      ],
    );
    expect(credits).toMatchObject([{ title: { space: "movies" }, job: "Producer" }]);
  });
});

it("formats partial staff dates and omits missing profile fields", () => {
  expect(
    staffFacts({ name: {}, dateOfBirth: { year: null, month: 5, day: 10 }, yearsActive: [1999] }),
  ).toEqual([
    { label: "Birth", value: "May 10" },
    { label: "Years active", value: "1999–Present" },
  ]);
  expect(
    staffFacts({
      name: {},
      dateOfDeath: { year: 2010, month: null, day: null },
      yearsActive: [1980, 2009],
    }),
  ).toEqual([
    { label: "Death", value: "2010" },
    { label: "Years active", value: "1980–2009" },
  ]);
});

it("combines short films with Documentary and narrower runtime limits", () => {
  const filters = { shorts: "1", genre: "Documentary" };
  const path = tmdbListPath("movies", "", 1, filters);
  expect(path).toContain("with_genres=99");
  expect(path).toContain("with_runtime.gte=1");
  expect(path).toContain("with_runtime.lte=40");
  expect(tmdbListPath("movies", "", 1, { ...filters, maxRuntime: "20" })).toContain(
    "with_runtime.lte=20",
  );
});
