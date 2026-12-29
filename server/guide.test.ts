import { it, expect, vi, afterEach } from "vite-plus/test";
import { handleGuide } from "./guide";
const guide = (source: string) => new Request("https://example.org/api/guide?source=" + source);
afterEach(() => {
  vi.unstubAllGlobals();
});
it("limits guide downloads to known sources", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect((await handleGuide(guide("https://example.org"), () => {})).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});
it("streams compressed listings using a canonical cache key", async () => {
  const cache = { match: vi.fn(), put: vi.fn().mockResolvedValue(undefined) };
  const fetch = vi
    .fn()
    .mockResolvedValue(
      new Response("compressed", { headers: { "Content-Type": "application/gzip" } }),
    );
  vi.stubGlobal("caches", { default: cache });
  vi.stubGlobal("fetch", fetch);
  const result = await handleGuide(guide("atlas&extra=test"), () => {});
  expect(await result.text()).toBe("compressed");
  expect(cache.put.mock.calls[0][0].url).toBe("https://example.org/api/guide?source=atlas");
  expect(fetch).toHaveBeenCalledWith(
    "https://broadcastatlas.com/guide.xml.gz",
    expect.objectContaining({ redirect: "manual" }),
  );
});
