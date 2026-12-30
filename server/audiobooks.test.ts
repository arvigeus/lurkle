import { afterEach, expect, it, vi } from "vite-plus/test";
import { handlePodcasts } from "./podcasts";
import { clearCooldowns } from "../src/lib/cooldown";
import { handleAudiobooks } from "./audiobooks";

const request = (query: string) =>
  handleAudiobooks(new Request("https://example.com/api/audiobooks?" + query));
afterEach(() => {
  vi.unstubAllGlobals();
  clearCooldowns();
  vi.useRealTimers();
});

it("validates the catalog request before contacting Apple", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  for (const query of ["country=../&q=test", "id=0", "q=", "q=test&by=anything"])
    expect((await request(query)).status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
});

it("returns only audiobook metadata and keeps searches private", async () => {
  const fetcher = vi.fn(async (_url: string) =>
    Response.json({
      results: [
        {
          wrapperType: "audiobook",
          collectionId: 123,
          collectionName: "Example",
          artistName: "Author",
          previewUrl: "https://example.org/preview",
        },
        { kind: "ebook", trackId: 456, trackName: "Other" },
      ],
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  const response = await request("country=GB&q=Example&by=author");
  expect(response.headers.get("Cache-Control")).toContain("private");
  expect(await response.json()).toMatchObject([{ id: 123, name: "Example", author: "Author" }]);
  const url = new URL(fetcher.mock.calls[0][0]);
  expect(url.searchParams.get("media")).toBe("audiobook");
  expect(url.searchParams.get("attribute")).toBe("authorTerm");
  await request("country=GB&id=123");
  expect(new URL(fetcher.mock.calls[1][0]).pathname).toBe("/lookup");
});

it("reads regional charts and accepts a storefront with no chart", async () => {
  const fetcher = vi.fn(async (url: string) =>
    Response.json({
      feed: url.includes("/bg/")
        ? {}
        : {
            entry: [
              {
                id: {
                  attributes: { "im:id": "55" },
                  label: "https://books.apple.com/us/audiobook/id55",
                },
                "im:name": { label: "Example" },
                "im:releaseDate": { label: "2025-05-01" },
              },
            ],
          },
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  expect(await (await request("country=BG&chart=1")).json()).toEqual([]);
  expect(await (await request("country=US&chart=1")).json()).toMatchObject([
    { id: 55, name: "Example", date: "2025-05-01" },
  ]);
  expect((await request("chart=1&q=anything")).status).toBe(400);
});
it("marks upstream Apple throttling and preserves the requested wait", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "35" } }))
    .mockResolvedValueOnce(Response.json({ results: [] }));
  vi.stubGlobal("fetch", fetcher);
  const result = await request("q=example");
  expect(result.status).toBe(429);
  expect(result.headers.get("X-Lurkle-Limit")).toBe("apple");
  expect(result.headers.get("Retry-After")).toBe("35");
  expect(result.headers.get("Cache-Control")).toContain("no-store");
  vi.advanceTimersByTime(10000);
  const podcasts = () => handlePodcasts(new Request("https://example.org/api/podcasts?q=test"));
  expect((await podcasts()).headers.get("Retry-After")).toBe("25");
  expect(fetcher).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(25000);
  expect((await podcasts()).status).toBe(200);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
