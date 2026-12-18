import { describe, expect, it } from "vite-plus/test";
import {
  itemKey,
  itemPath,
  parseTitleSlug,
  titleSlug,
  type Broadcast,
  type Title,
  type TitleRef,
} from "./media";

const title = (ref: TitleRef, space: "movies" | "series" = "movies"): Title => ({
  kind: "title",
  space,
  ref,
  name: "Test",
});

describe("title slugs", () => {
  it.each<[TitleRef, "movies" | "series", string]>([
    [{ source: "tmdb", id: 603 }, "movies", "tmdb-603"],
    [{ source: "anime", id: 5114 }, "series", "anime-5114"],
    [{ source: "imdb", id: "tt0133093" }, "movies", "tt0133093"],
    [{ source: "tvmaze", id: 82 }, "series", "82"],
  ])("round-trips %j", (ref, space, slug) => {
    expect(titleSlug(ref)).toBe(slug);
    expect(parseTitleSlug(slug, space)).toEqual(ref);
  });

  it("reads bare numbers as TVmaze only for series", () => {
    expect(parseTitleSlug("82", "movies")).toBeUndefined();
  });

  it.each([
    "",
    "tmdb-",
    "tmdb-0",
    "tmdb-x",
    "anime-0",
    "tt",
    "TT0133093",
    "-1",
    "1.5",
    "99999999999999999999",
  ])("rejects %j", (slug) => {
    expect(parseTitleSlug(slug, "series")).toBeUndefined();
  });
});

describe("item identity", () => {
  it("keeps the source in a title's key, so equal IDs of two catalogs differ", () => {
    expect(itemKey(title({ source: "tmdb", id: 82 }, "series"))).not.toBe(
      itemKey(title({ source: "tvmaze", id: 82 }, "series")),
    );
  });

  it("gives pages to titles and books", () => {
    expect(itemPath(title({ source: "tmdb", id: 603 }))).toBe("/movies/tmdb-603");
    expect(
      itemPath({ kind: "book", space: "books", id: "OL45804W", name: "Fantastic Mr Fox" }),
    ).toBe("/books/OL45804W");
  });

  it("keys broadcasts by space, so a radio and a TV ID can match", () => {
    const radio: Broadcast = {
      kind: "broadcast",
      space: "radio",
      id: "x",
      name: "X",
      details: "",
      streams: [],
    };
    expect(itemKey(radio)).toBe("radio/x");
    expect(itemKey({ ...radio, space: "television" })).toBe("television/x");
  });
});
