import { afterEach, expect, it, vi } from "vite-plus/test";
import { enrich } from "./enrichment";
const game = { title: "Test", system: "Game Boy", id: "b".repeat(40) };
const signal = new AbortController().signal;
afterEach(() => {
  vi.unstubAllGlobals();
});
it("skips web games and reuses metadata without sending titles or files", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({ summary: "Detail" }));
  vi.stubGlobal("fetch", fetch);
  expect(await enrich({ ...game, url: "https://example.org" }, signal)).toEqual({});
  expect(fetch).not.toHaveBeenCalled();
  expect(await enrich(game, signal)).toEqual({ summary: "Detail" });
  expect(await enrich(game, signal)).toEqual({ summary: "Detail" });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][1].headers).toEqual({ "X-Game-SHA1": game.id });
});
it("refreshes when keys change and sends credentials only in authorization headers", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ summary: "Updated" }));
  vi.stubGlobal("fetch", fetch);
  await enrich(game, signal, {});
  expect(await enrich(game, signal, { igdbClientId: "app", igdbClientSecret: "secret" })).toEqual({
    summary: "Updated",
  });
  expect(fetch.mock.calls[1]).toEqual([
    "/api/game-details",
    expect.objectContaining({
      headers: { Authorization: "Basic " + btoa("app:secret"), "X-Game-SHA1": game.id },
      redirect: "error",
      cache: "no-store",
    }),
  ]);
});
