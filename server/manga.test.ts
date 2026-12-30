import { expect, it, vi, afterEach } from "vite-plus/test";
import { handleManga } from "./manga";
const lookup = (query: string) =>
  handleManga(new Request("https://example.org/api/manga?" + query));
const id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
afterEach(() => vi.unstubAllGlobals());
it("requires an exact AniList link even when titles are alike", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({
      data: [
        { id: "different", attributes: { links: { al: "45" } } },
        { id, attributes: { links: { al: "46" } } },
      ],
    }),
  );
  expect(await (await lookup("title=A&anilist=46")).json()).toEqual({ series: id });
  expect(await (await lookup("title=A&anilist=47")).json()).toEqual({ series: null });
});
it("includes linked English releases and rejects unsafe, empty or non-English entries", async () => {
  const attributes = { pages: 22, translatedLanguage: "en", chapter: "1" };
  const data = [
    attributes,
    { ...attributes, pages: 0 },
    { ...attributes, pages: 0, chapter: "2", externalUrl: "https://example.com" },
    { ...attributes, externalUrl: "javascript:void(0)" },
    { ...attributes, translatedLanguage: "es" },
  ].map((attributes) => ({ id, attributes }));
  vi.stubGlobal("fetch", async (url: string) => {
    expect(new URL(url).searchParams.get("includeExternalUrl")).toBe("1");
    return Response.json({ data, total: data.length });
  });
  expect(await (await lookup("series=" + id)).json()).toEqual({
    chapters: [
      { id, count: 22, number: "1" },
      { id, count: 0, number: "2", external: "https://example.com/" },
    ],
    more: false,
  });
});
it("validates IDs and pagination before any upstream request", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  for (const query of ["chapter=../x", "series=" + id + "&offset=-500", "title=X&anilist=bad"])
    expect((await lookup(query)).status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
});
