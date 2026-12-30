import { afterEach, expect, it, vi } from "vite-plus/test";
import { handlePodcasts } from "./podcasts";
const request = (query: string) =>
  handlePodcasts(new Request("https://example.com/api/podcasts?" + query));
afterEach(() => vi.unstubAllGlobals());
it("validates show IDs and countries before contacting the directory", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  for (const query of ["id=-1", "country=../", "id=0", "q=" + "x".repeat(201)])
    expect((await request(query)).status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
});
it("maps regional chart entries and keeps search requests private", async () => {
  const fetcher = vi.fn(async (url: string) =>
    Response.json(
      url.includes("/rss/")
        ? {
            feed: {
              entry: [
                {},
                {
                  id: { attributes: { "im:id": "123" }, label: "https://example.com" },
                  "im:name": { label: "Science" },
                },
              ],
            },
          }
        : { results: [] },
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  expect(await (await request("country=GB")).json()).toMatchObject([
    { id: "123", name: "Science" },
  ]);
  expect(fetcher.mock.calls[0][0]).toContain("/gb/rss/");
  const search = await request("q=A%26B");
  expect(search.headers.get("Cache-Control")).toContain("private");
  expect(new URL(fetcher.mock.calls[1][0]).searchParams.get("term")).toBe("A&B");
});
