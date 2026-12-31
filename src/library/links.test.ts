import { describe, expect, it } from "vite-plus/test";
import type { Title } from "../media";
import * as v from "valibot";
import { TitleLink } from "../schemas";
import { belongsTo, createLinks, newLink } from "./links";

const matrix: Title = {
  kind: "title",
  space: "movies",
  ref: { source: "imdb", id: "tt0133093" },
  name: "The Matrix",
  imdbId: "tt0133093",
  tmdbId: 603,
};

describe("title links", () => {
  it("follows its title into another catalog through a shared ID", () => {
    const link = newLink(matrix, "https://www.youtube.com/watch?v=abc");
    expect(link.name).toBe("youtube.com");
    expect(
      belongsTo(link, { ...matrix, ref: { source: "tmdb", id: 603 }, imdbId: undefined }),
    ).toBe(true);
  });

  it("stays with its space", () => {
    expect(belongsTo(newLink(matrix, "https://a.example/"), { ...matrix, space: "series" })).toBe(
      false,
    );
  });

  it("matches anime by MyAnimeList ID only, since one TMDB series spans several", () => {
    const season1 = { ...matrix, malId: 1 };
    const link = newLink(season1, "https://a.example/");
    expect(belongsTo(link, { ...season1, malId: 2 })).toBe(false);
    expect(belongsTo(link, season1)).toBe(true);
  });

  it.each(["http://a.example/", "javascript:alert(1)", "not a link", "https://u:p@a.example/"])(
    "refuses %j",
    (address) => {
      expect(() => newLink(matrix, address)).toThrow(/HTTPS/);
    },
  );
});

describe("series links", () => {
  const series: Title = { ...matrix, space: "series" };
  const url = "https://example.org/watch";
  const at = { season: 2, episode: 4 };
  const whole = newLink(series, url);
  const single = newLink(series, url, "Local", at);

  it("keeps the same URL separate across episodes and the whole series", async () => {
    const other = newLink(series, url, "Other season", { ...at, season: 1 });
    const links = createLinks([whole, single], () => [other, { ...single, name: "Remote" }]);
    expect(links.of(series)).toEqual([whole]);
    expect(links.of(series, at)).toEqual([single]);
    expect(links.of(series, { ...at, season: 1 })).toEqual([other]);
    expect(links.of(series, { ...at, episode: 5 })).toEqual([]);
    await expect(links.add(series, single)).rejects.toThrow(/episode already/);
  });

  it("preserves old links and validates episode positions on import", () => {
    expect(v.parse(TitleLink, whole)).toEqual(whole);
    expect(v.parse(TitleLink, single)).toEqual({ ...whole, ...at, name: "Local" });
    expect(v.is(TitleLink, { ...whole, episode: 4 })).toBe(false);
    expect(v.is(TitleLink, { ...whole, season: 2 })).toBe(false);
    expect(v.is(TitleLink, { ...single, space: "movies" })).toBe(false);
  });
});
