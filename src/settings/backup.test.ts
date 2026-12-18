import { describe, expect, it } from "vite-plus/test";
import { EMPTY, type Stored } from "../storage";
import { encodeBackup, readBackup } from "./backup";

const data: Stored = {
  ...EMPTY,
  settings: {
    ...EMPTY.settings,
    keys: { tmdb: "secret-token" },
    region: "BG",
    playlist: "PL123456789",
  },
  providers: [{ space: "movies", name: "A", mode: "link", url: "https://a.example/{imdbId}" }],
  favorites: [{ kind: "book", space: "books", id: "OL45804W", name: "Fantastic Mr Fox" }],
  links: [
    {
      space: "movies",
      title: "Test",
      key: "movies/tmdb-1",
      name: "Link",
      url: "https://example.org",
    },
  ],
  remembered: { movies: "?genre=Drama" },
};

describe("backup", () => {
  it("leaves keys out unless asked", () => {
    const text = encodeBackup(data, false);
    expect(JSON.parse(text)).not.toHaveProperty("keys");
    expect(encodeBackup(data, true)).toContain("secret-token");
  });

  it("exports only the library, playlist and optional keys alongside file metadata", () => {
    expect(JSON.parse(encodeBackup(data, true))).toEqual({
      format: "lurkle.backup",
      version: 1,
      exported: expect.any(String),
      keys: data.settings.keys,
      playlist: data.settings.playlist,
      favorites: data.favorites,
      links: data.links,
    });
  });

  it("ignores providers and device preferences even if supplied", () => {
    const file = JSON.parse(encodeBackup(data, true));
    const here = { ...EMPTY, settings: { ...EMPTY.settings, region: "FR", videoVisible: false } };
    const restored = readBackup(
      JSON.stringify({
        ...file,
        providers: data.providers,
        providerList: null,
        settings: data.settings,
        remembered: data.remembered,
      }),
      here,
    );
    expect(restored).toEqual({
      providerList: null,
      settings: { ...here.settings, keys: data.settings.keys, playlist: data.settings.playlist },
      favorites: data.favorites,
      links: data.links,
    });
  });

  it("backs up only the subscription address and preserves a matching cache", () => {
    const providerList = {
      url: "https://example.org/list",
      providers: data.providers,
      updated: 123,
      checked: 456,
    };
    const here = { ...data, providerList };
    const text = encodeBackup(here, false);
    expect(JSON.parse(text).providerListUrl).toBe(providerList.url);
    expect(text).not.toContain("a.example");
    expect(readBackup(text, EMPTY).providerList).toEqual({
      url: providerList.url,
      providers: [],
      updated: 0,
      checked: 0,
    });
    expect(readBackup(text, here).providerList).toBe(providerList);
    expect(readBackup(encodeBackup(EMPTY, true), here).providerList).toBe(providerList);
  });

  it("rejects unsafe subscription URLs", () => {
    const file = JSON.parse(encodeBackup(data, true));
    file.providerListUrl = "http://example.org/list";
    expect(() => readBackup(JSON.stringify(file), EMPTY)).toThrow(/damaged/);
  });

  it("keeps saved keys when none are included", () => {
    const here = { ...EMPTY, settings: { ...EMPTY.settings, keys: { omdb: "mine" } } };
    expect(readBackup(encodeBackup(data, false), here).settings.keys).toEqual(here.settings.keys);
  });

  it("tells a provider file from a backup", () => {
    expect(() => readBackup("[]", EMPTY)).toThrow(/isn’t a Lurkle backup/);
  });

  it("refuses a damaged backup", () => {
    const damaged = JSON.parse(encodeBackup(data, false));
    damaged.links[0].url = "http://insecure.example/";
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
