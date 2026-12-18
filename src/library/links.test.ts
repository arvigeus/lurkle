import { describe, expect, it } from "vite-plus/test";
import type { Title } from "../media";
import { belongsTo, newLink } from "./links";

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
