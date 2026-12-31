import { expect, it, vi, afterEach } from "vite-plus/test";
import { mangaVolumes, chapterPages } from "./mangadex";
import { readingSources } from "./reading";
const signal = new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());
it("uses the AniList identifier and retries the romanized title, merging releases across feed pages", async () => {
  const source = readingSources({
    kind: "book",
    space: "books",
    id: "manga-77",
    name: "Example",
    romaji: "Rei",
  });
  expect(source).toEqual([{ kind: "manga", id: "77", title: "Example", alternate: "Rei" }]);
  const chapter = { number: "1", id: "first", volume: "1", count: 32, title: "A" };
  const fetcher = vi.fn(async (url: string) => {
    const query = new URL(url, "https://example.com").searchParams;
    if (query.has("title"))
      return Response.json({ series: query.get("title") === "Rei" ? "match" : null });
    return Response.json(
      query.get("offset") === "0"
        ? { chapters: [{ ...chapter, count: 0, external: "https://example.com/1" }], more: true }
        : {
            chapters: [
              chapter,
              { ...chapter, id: "duplicate" },
              {
                ...chapter,
                id: "link",
                external: "https://example.com/1a",
                number: "1.1",
                count: 0,
              },
              { ...chapter, number: "1.5", id: "bonus" },
            ],
            more: false,
          },
    );
  });
  vi.stubGlobal("fetch", fetcher);
  const result = await mangaVolumes("77", "Example", "Rei", signal);
  expect(result.edition).toBe("match");
  expect(result.volumes.map((v) => v.chapter)).toEqual(["first", "link", "bonus"]);
  expect(result.volumes[0].external).toBeUndefined();
  expect(result.volumes[1].external).toBe("https://example.com/1a");
  expect(result.volumes[1].description).toBeUndefined();
  expect(fetcher).toHaveBeenCalledTimes(4);
});
it("uses the assigned chapter host and rejects other domains", async () => {
  const manifest = (host: string) =>
    Response.json({ baseUrl: "https://" + host, chapter: { hash: "a12", data: ["page one.png"] } });
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(manifest("cdn.mangadex.network"))
      .mockResolvedValueOnce(manifest("mangadex.org.example.com")),
  );
  expect(await chapterPages("one", signal)).toEqual([
    "https://cdn.mangadex.network/data/a12/page%20one.png",
  ]);
  await expect(chapterPages("two", signal)).rejects.toThrow(/readable pages/);
});
it("leaves an empty feed available for archive and search results", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ series: "match" }))
      .mockResolvedValueOnce(Response.json({ chapters: [], more: false })),
  );
  expect(await mangaVolumes("77", "Example", undefined, signal)).toEqual({
    edition: "match",
    volumes: [],
  });
});
