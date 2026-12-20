import { afterEach, expect, it, vi } from "vite-plus/test";
import { cover, webMetadata, webArtwork } from "./library";
afterEach(() => vi.unstubAllGlobals());
const game = { id: "1", system: "Web", title: "Demo", url: "https://example.org/play" };
it("prefers card artwork, then a site icon, then favicon.ico", async () => {
  const fetch = vi.fn(async () =>
    Response.json({
      art: "https://example.org/card.png",
      icon: "https://example.org/icon.png",
      description: "Play now",
    }),
  );
  vi.stubGlobal("fetch", fetch);
  const metadata = await webMetadata(game.url + "#private");
  expect(fetch).toHaveBeenCalledWith(
    "/api/game-metadata",
    expect.objectContaining({ headers: { "X-Game-URL": game.url } }),
  );
  expect(cover({ ...game, ...metadata })).toBe("https://example.org/card.png");
  expect(cover({ ...game, ...metadata, art: undefined })).toBe("https://example.org/icon.png");
  expect(metadata.description).toBe("Play now");
});
it("allows offline imports", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  expect(cover({ ...game, ...(await webMetadata(game.url)) })).toBe(
    "https://example.org/favicon.ico",
  );
});

it("includes the saved site icon on detail pages without a preview", () => {
  const icon = "https://example.org/play/favicon.ico";
  expect(webArtwork({ ...game, icon })).toEqual([icon, "https://example.org/favicon.ico"]);
});
