import { describe, expect, it } from "vite-plus/test";
import { EMPTY, type Stored } from "../storage";
import { encodeBackup, readBackup } from "./backup";

const data: Stored = {
  ...EMPTY,
  settings: { ...EMPTY.settings, keys: { tmdb: "secret-token" }, region: "BG" },
  providers: [{ space: "movies", name: "A", mode: "link", url: "https://a.example/{imdbId}" }],
  favorites: [{ kind: "book", space: "books", id: "OL45804W", name: "Fantastic Mr Fox" }],
  remembered: { movies: "?genre=Drama" },
};

describe("backup", () => {
  it("leaves keys out unless asked", () => {
    const text = encodeBackup(data, false);
    expect(text).not.toContain("secret-token");
    expect(encodeBackup(data, true)).toContain("secret-token");
  });

  it("leaves out where each space was left", () => {
    expect(encodeBackup(data, true)).not.toContain("genre=Drama");
  });

  it("restores everything it holds", () => {
    const restored = readBackup(encodeBackup(data, true), EMPTY);
    expect(restored.settings).toEqual(data.settings);
    expect(restored.providers).toEqual(data.providers);
    expect(restored.favorites).toEqual(data.favorites);
  });

  it("keeps this browser's keys and places when the backup has no keys", () => {
    const here: Stored = {
      ...EMPTY,
      settings: { ...EMPTY.settings, keys: { omdb: "mine" } },
      remembered: { books: "?q=x" },
    };
    const restored = readBackup(encodeBackup(data, false), here);
    expect(restored.settings.keys).toEqual({ omdb: "mine" });
    expect(restored.settings.region).toBe("BG");
    expect(restored.remembered).toEqual({ books: "?q=x" });
  });

  it("tells a provider file from a backup", () => {
    expect(() => readBackup("[]", EMPTY)).toThrow(/isn’t a Lurkle backup/);
  });

  it("refuses a damaged backup", () => {
    const damaged = JSON.parse(encodeBackup(data, false));
    damaged.providers[0].url = "http://insecure.example/{id}";
    expect(() => readBackup(JSON.stringify(damaged), EMPTY)).toThrow(/damaged/);
  });

  it("refuses favorites with unsafe addresses", () => {
    const damaged = JSON.parse(encodeBackup(data, false));
    damaged.favorites = [
      { kind: "book", space: "books", id: "x", name: "X", art: "javascript:alert(1)" },
    ];
    expect(() => readBackup(JSON.stringify(damaged), EMPTY)).toThrow(/damaged/);
  });
});
