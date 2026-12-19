import { expect, it, vi } from "vite-plus/test";
import { gameMetadata, publicAddress } from "./gameMetadata";
it("resolves relative previews and excludes local or credentialed URLs", () => {
  const base = new URL("https://example.org/play/");
  expect(publicAddress("../img.png", base)?.href).toBe("https://example.org/img.png");
  for (const url of [
    "http://example.org",
    "https://localhost",
    "https://127.1",
    "https://[::1]",
    "https://user@example.org",
    "https://example.org:8443",
    "https://host.local",
  ])
    expect(publicAddress(url)).toBeUndefined();
});
it("validates redirect destinations before following them", async () => {
  const fetch = vi.fn(async () => Response.redirect("https://127.0.0.1"));
  vi.stubGlobal("fetch", fetch);
  try {
    const response = await gameMetadata(
      new Request("https://example.org/api/game-metadata", {
        method: "POST",
        headers: { "X-Game-URL": "https://game.example.org" },
      }),
    );
    expect(await response.json()).toEqual({});
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
