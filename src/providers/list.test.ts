import { createRoot, flush } from "solid-js";
import { it, expect, vi } from "vite-plus/test";
import * as v from "valibot";
import { createApp } from "../app/context";
import { EMPTY } from "../storage";
import { ProviderList } from "../schemas";
import type { Concert, Title } from "../media";
import { encodeBackup } from "../settings/backup";
import { readList } from "./file";
import { loadProviderList, refreshProviderList } from "./list";

const concert: Concert = {
  kind: "concert",
  space: "music",
  id: "local-show",
  name: "Show",
  parts: [{ name: "", url: "https://example.org/video.mp4" }],
};
const game = {
  id: "b80ac63e-1473-4ac0-aae9-6098fab35cdc",
  title: "Game",
  system: "Web",
  url: "https://example.org/play",
};
const movie: Title = {
  kind: "title",
  space: "movies",
  ref: { source: "tmdb", id: 1 },
  name: "Film",
};
const link = {
  key: "movies/tmdb-1",
  space: "movies" as const,
  title: "Film",
  url: "https://example.org/film",
  name: "Watch",
};
const feed = {
  format: "lurkle.providers",
  version: 1,
  concerts: [concert],
  links: [link],
  games: [game],
};
const list = {
  url: "https://example.org/list",
  updated: 100,
  checked: 100,
  ...readList(JSON.stringify(feed)),
};

it("caches library sections and accepts older provider-only caches", () => {
  expect(v.parse(ProviderList, list)).toMatchObject({
    favorites: [concert],
    links: [link],
    games: [game],
  });
  expect(v.is(ProviderList, { url: list.url, providers: [], checked: 0, updated: 0 })).toBe(true);
  const backup = encodeBackup({ ...EMPTY, favorites: [concert], links: [link] }, [
    "favorites",
    "links",
  ]);
  expect(readList(backup)).toMatchObject({ favorites: [concert], links: [link] });
});
it("keeps subscribed entries out of local data and gives local copies priority", () => {
  const app = createRoot(() => createApp({ ...EMPTY, providerList: list }));
  flush();
  expect(app.favorites.remote(concert)).toBe(true);
  expect(app.favorites.own()).toEqual([]);
  expect(app.links.all()).toEqual([]);
  expect(app.links.of(movie)).toEqual([link]);
  app.links.reset([{ ...link, name: "Local link" }]);
  app.favorites.reset([{ ...concert, name: "My show" }]);
  flush();
  expect(app.links.of(movie).map((x) => x.name)).toEqual(["Local link"]);
  expect(app.favorites.all().map((x) => x.name)).toEqual(["My show"]);
  expect(app.favorites.remote(concert)).toBe(false);
  app.settings.reset({ providerList: null });
  flush();
  expect(app.favorites.all()).toEqual(app.favorites.own());
  expect(app.links.of(movie)).toEqual(app.links.all());
});
it("drops unrelated settings and refuses unsafe library rows", () => {
  const parsed = readList(
    JSON.stringify({
      ...feed,
      keys: { tmdb: "secret" },
      playlist: "test",
      providerListUrl: "https://example.org",
    }),
  );
  expect(parsed).not.toHaveProperty("keys");
  expect(parsed).not.toHaveProperty("playlist");
  expect(parsed).not.toHaveProperty("providerListUrl");
  for (const bad of [
    { games: [{ ...game, url: "javascript:alert()" }] },
    { links: [{ ...link, url: "http://unsafe.example" }] },
    { concerts: [{ ...concert, parts: [] }] },
  ])
    expect(() => readList(JSON.stringify({ ...feed, ...bad }))).toThrow();
});
it("keeps the last complete library if a refresh fails validation", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ ...feed, games: [{}] }));
  try {
    const refreshed = await refreshProviderList(list);
    expect(refreshed).toMatchObject({
      ...list,
      checked: expect.any(Number),
      error: expect.any(String),
    });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("resolves the subscription index and defers issue files until a series opens", async () => {
  const url = "https://example.org/lists/feed.json";
  const series = {
    id: "retro",
    name: "Retro",
    source: "Press",
    link: "https://example.org",
    issues: "retro.json",
  };
  const indexed = { ...feed, periodicals: "periodicals/index.json" };
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json(indexed))
    .mockResolvedValueOnce(Response.json([series]))
    .mockResolvedValueOnce(Response.json(indexed))
    .mockResolvedValueOnce(Response.json([series, series]))
    .mockResolvedValueOnce(Response.json(indexed))
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  try {
    const cached = await loadProviderList(url);
    expect(fetcher.mock.calls.map(([address]) => address)).toEqual([
      url,
      "https://example.org/lists/periodicals/index.json",
    ]);
    expect(v.parse(ProviderList, cached).periodicals).toEqual([
      { ...series, issues: "https://example.org/lists/periodicals/retro.json" },
    ]);
    for (let i = 0; i < 2; i++) {
      const refreshed = await refreshProviderList(cached);
      expect(refreshed).toMatchObject({
        ...cached,
        checked: expect.any(Number),
        error: expect.any(String),
      });
    }
  } finally {
    fetcher.mockRestore();
  }
});
it("rejects unsafe index locations", () => {
  for (const periodicals of [
    "http://example.org/index.json",
    "//example.org/data.json",
    "../index.json",
    "javascript:void(0)",
  ])
    expect(() => readList(JSON.stringify({ ...feed, periodicals }))).toThrow();
});

it("merges provider indexes in order, resolves each base and preserves the cache on conflicting IDs", async () => {
  const url = "https://example.org/s/feed.json";
  const remote = "https://other.example/catalog/index.json";
  const feed = { periodicals: ["press/index.json", remote, "press/index.json"] };
  const first = { id: "press-one", name: "One", source: "Press", link: url, issues: "issues.json" };
  const second = { ...first, id: "other-two", name: "Two", source: "Other" };
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json(feed))
    .mockResolvedValueOnce(Response.json([first]))
    .mockResolvedValueOnce(Response.json([second]))
    .mockResolvedValueOnce(Response.json(feed))
    .mockResolvedValueOnce(Response.json([first]))
    .mockResolvedValueOnce(Response.json([{ ...second, id: first.id }]));
  try {
    const cached = await loadProviderList(url);
    expect(fetcher.mock.calls.map(([address]) => address)).toEqual([
      url,
      "https://example.org/s/press/index.json",
      remote,
    ]);
    expect(cached.periodicals).toEqual([
      { ...first, issues: "https://example.org/s/press/issues.json" },
      { ...second, issues: "https://other.example/catalog/issues.json" },
    ]);
    const refreshed = await refreshProviderList(cached);
    expect(refreshed.periodicals).toEqual(cached.periodicals);
    expect(refreshed.error).toContain(first.id);
  } finally {
    fetcher.mockRestore();
  }
});

it("rejects an unsafe path anywhere in an index array", () => {
  expect(() =>
    readList(JSON.stringify({ periodicals: ["valid.json", "../invalid.json"] })),
  ).toThrow();
});

it("groups magazines under named catalog providers alongside external links", async () => {
  const source = {
    space: "Periodicals",
    mode: "Catalog",
    name: "Example Press",
    url: "press/index.json",
  };
  const other = { ...source, name: "Other Press", url: "https://other.example/index.json" };
  const link = { space: "Books", name: "Search", url: "https://example.org/?q={title}" };
  const magazine = {
    name: "Retro",
    source: "Archive",
    link: "https://example.org/",
    issues: "issues.json",
  };
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ providers: [link, source, other] }))
    .mockResolvedValueOnce(
      Response.json([
        { ...magazine, id: "one" },
        { ...magazine, id: "two", name: "Reviews" },
      ]),
    )
    .mockResolvedValueOnce(Response.json([{ ...magazine, id: "three" }]));
  try {
    const cached = await loadProviderList("https://example.org/s/feed.json");
    expect(cached.providers.map((p) => p.name)).toEqual(["Search"]);
    expect(cached.periodicals?.map((p) => [p.source, p.name])).toEqual([
      ["Example Press", "Retro"],
      ["Example Press", "Reviews"],
      ["Other Press", "Retro"],
    ]);
    expect(cached.periodicals?.[0].issues).toBe("https://example.org/s/press/issues.json");
    expect(cached.periodicals?.[2].issues).toBe("https://other.example/issues.json");
  } finally {
    fetcher.mockRestore();
  }
  for (const invalid of [
    { ...source, url: "../index.json" },
    { ...source, space: "Games" },
    { ...source, name: " " },
  ])
    expect(() => readList(JSON.stringify({ providers: [invalid] }))).toThrow();
});
