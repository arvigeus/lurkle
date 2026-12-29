import { createRoot, flush } from "solid-js";
import { it, expect, vi } from "vite-plus/test";
import * as v from "valibot";
import { createApp } from "../app/context";
import { EMPTY } from "../storage";
import { ProviderList } from "../schemas";
import type { Concert, Title } from "../media";
import { encodeBackup } from "../settings/backup";
import { readList } from "./file";
import { refreshProviderList } from "./list";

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
