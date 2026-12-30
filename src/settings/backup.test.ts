import { cover, mergeGames } from "../games/library";
import example from "../../docs/example-backup.json?raw";
import { describe, expect, it } from "vite-plus/test";
import { EMPTY, type Stored } from "../storage";
import { encodeBackup, readBackup, SECTIONS } from "./backup";
import { DEFAULT_AMBIENT_PINS } from "../playback/ambientSelection";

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
  const list = {
    url: "https://example.org/list",
    providers: data.providers,
    updated: 123,
    checked: 456,
  };
  const web = {
    id: "b80ac63e-1473-4ac0-aae9-6098fab35cdc",
    title: "Test",
    url: "https://example.org/play",
    system: "Web",
  };
  const favorite = { id: "a".repeat(40), title: "Demo", system: "Game Boy", favorite: true };
  const here = { ...data, providerList: list, games: [web, favorite] };
  it("exports only favorites and links and never serializes ROMs", () => {
    const file = new File(["test"], "demo.gb");
    const local = { ...favorite, file };
    const other = { ...local, id: "b".repeat(40), favorite: false };
    const text = encodeBackup({ ...here, games: [web, local, other] }, ["games"]);
    expect(JSON.parse(text).games).toEqual([web, favorite]);
    const merged = mergeGames([local, other], []);
    expect(merged.get(local.id)?.file).toBe(file);
    expect(merged.get(local.id)?.favorite).toBe(false);
    expect(mergeGames([other], here.games).size).toBe(3);
    expect(cover(web)).toBe("https://example.org/favicon.ico");
    expect(cover({ ...web, art: "https://example.org/a.png" })).toBe("https://example.org/a.png");
  });

  it("exports all sections by default without device preferences or subscription cache", () => {
    const text = encodeBackup(here);
    expect(JSON.parse(text)).toEqual({
      format: "lurkle.backup",
      version: 2,
      exported: expect.any(String),
      keys: data.settings.keys,
      playlist: data.settings.playlist,
      ambientPins: DEFAULT_AMBIENT_PINS,
      providerListUrl: list.url,
      providers: [
        { space: "Movies", name: "A", mode: "External link", url: "https://a.example/{imdbId}" },
      ],
      favorites: data.favorites,
      links: data.links,
      games: here.games,
    });
    const { sections, changes } = readBackup(text, EMPTY);
    expect(sections).toEqual(SECTIONS);
    expect(changes).toEqual({
      settings: {
        ...EMPTY.settings,
        keys: data.settings.keys,
        playlist: data.settings.playlist,
        ambientPins: DEFAULT_AMBIENT_PINS,
      },
      providers: data.providers,
      providerList: { url: list.url, providers: [], updated: 0, checked: 0 },
      favorites: data.favorites,
      links: data.links,
      games: here.games,
    });
  });

  it.each(SECTIONS)("exports and restores %s alone", (key) => {
    const text = encodeBackup(here, [key]);
    expect(Object.keys(JSON.parse(text))).toEqual(["format", "version", "exported", key]);
    const { changes, sections } = readBackup(text, EMPTY);
    expect(sections).toEqual([key]);
    if (key === "ambientPins")
      expect(changes).toEqual({
        settings: { ...EMPTY.settings, ambientPins: DEFAULT_AMBIENT_PINS },
      });
    else if (key === "playlist" || key === "keys")
      expect(changes).toEqual({ settings: { ...EMPTY.settings, [key]: here.settings[key] } });
    else if (key === "providerListUrl")
      expect(changes).toEqual({ providerList: { ...list, providers: [], checked: 0, updated: 0 } });
    else expect(changes).toEqual({ [key]: here[key] });
  });

  it("preserves a matching subscription and omitted sections", () => {
    expect(readBackup(encodeBackup(here, ["providerListUrl"]), here).changes).toEqual({});
    expect(readBackup(encodeBackup(EMPTY, ["providers", "favorites"]), here).changes).toEqual({
      providers: [],
      favorites: [],
    });
  });

  it("distinguishes empty sections from missing ones", () => {
    const { changes } = readBackup(encodeBackup(EMPTY), here);
    expect(changes).toEqual({
      settings: { ...here.settings, keys: {}, playlist: "", ambientPins: DEFAULT_AMBIENT_PINS },
      providers: [],
      providerList: null,
      favorites: [],
      links: [],
      games: [],
    });
  });
  it("refuses empty selections and empty backups", () => {
    expect(() => encodeBackup(data, [])).toThrow(/section/);
    expect(() => readBackup('{"format":"lurkle.backup","version":2}', data)).toThrow(/section/);
  });
  it.each([
    { games: [{ ...web, url: "javascript:alert(1)" }] },
    { games: [{ ...web, art: "http://unsafe.example" }] },
    { games: [web, web] },
    { version: 1 },
    { format: "lurkle.providers" },
    { providerListUrl: "http://unsafe.example" },
    { links: [{ ...data.links[0], url: "http://unsafe.example" }] },
    { favorites: [{ ...data.favorites[0], link: "javascript:alert(1)" }] },
    { providers: [{ name: "Bad", space: "Movies", url: "http://unsafe.example" }] },
  ])("rejects the whole import for invalid data %j", (bad) => {
    expect(() =>
      readBackup(JSON.stringify({ ...JSON.parse(encodeBackup(data)), ...bad }), EMPTY),
    ).toThrow(/damaged/);
  });
  it("reads the documented backup", () => {
    const { changes } = readBackup(example, EMPTY);
    expect(changes.links).toHaveLength(1);
    expect(changes.favorites).toHaveLength(1);
    expect(changes.providers).toHaveLength(1);
  });
});

it("includes both IGDB credentials only in the API keys section", () => {
  const keys = { igdbClientId: "client", igdbClientSecret: "private-value" };
  const source = { ...data, settings: { ...data.settings, keys } };
  expect(encodeBackup(source, ["providers"])).not.toContain("private-value");
  expect(readBackup(encodeBackup(source, ["keys"]), EMPTY).changes.settings?.keys).toEqual(keys);
});

it("round trips game platform restrictions in provider backups", () => {
  const providers: Stored["providers"] = [
    {
      space: "games",
      mode: "link",
      name: "DOS games",
      url: "https://example.org/{slug}-{year}/",
      platforms: ["DOS"],
    },
  ];
  expect(
    readBackup(encodeBackup({ ...data, providers }, ["providers"]), EMPTY).changes.providers,
  ).toEqual(providers);
});
