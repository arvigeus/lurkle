import { afterEach, expect, it, vi } from "vite-plus/test";
import { handleAudiobooks } from "./audiobooks";

const request = (query: string) =>
  handleAudiobooks(new Request("https://example.com/api/audiobooks?" + query));
afterEach(() => vi.unstubAllGlobals());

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
