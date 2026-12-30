import { afterEach, expect, it, vi } from "vite-plus/test";
import * as v from "valibot";
import { Favorite } from "../schemas";
import { podcasts } from "./podcasts";

afterEach(() => vi.unstubAllGlobals());
it("reads shows and audio episodes, ignoring insecure and video enclosures", async () => {
  const episode = {
    kind: "podcast-episode",
    episodeContentType: "audio",
    trackName: "Part one",
    trackId: 123,
    episodeUrl: "https://example.org/1.mp3",
    releaseDate: "2026-01-02T00:00:00Z",
  };
  const fetcher = vi.fn(async () =>
    Response.json([
      { collectionId: 42, trackName: "Show" },
      episode,
      { ...episode, episodeContentType: "video" },
      { ...episode, episodeUrl: "http://example.org/2.mp3" },
    ]),
  );
  vi.stubGlobal("fetch", fetcher);
  const { shows, episodes } = await podcasts(
    "US",
    "local filter",
    "42",
    new AbortController().signal,
  );
  expect(fetcher).toHaveBeenCalledWith("/api/podcasts?country=US&id=42", expect.anything());
  expect(shows[0].name).toBe("Show");
  expect(episodes).toHaveLength(1);
  expect(episodes[0].album).toBe("2026-01-02");
  expect([...episodes, ...shows].every((item) => v.is(Favorite, item))).toBe(true);
});

it("retries a failed public chart directly without sending search queries", async () => {
  const fetcher = vi.fn(async (url: string) =>
    url.startsWith("/api/")
      ? new Response(null, { status: 502 })
      : Response.json({
          feed: {
            entry: { id: { attributes: { "im:id": "42" } }, "im:name": { label: "Science" } },
          },
        }),
  );
  vi.stubGlobal("fetch", fetcher);
  const signal = new AbortController().signal;
  expect((await podcasts("BG", "", "", signal)).shows).toMatchObject([
    { id: "42", name: "Science" },
  ]);
  expect(fetcher.mock.calls[1][0]).toBe(
    "https://itunes.apple.com/bg/rss/toppodcasts/limit=50/json",
  );
  await expect(podcasts("BG", "science", "", signal)).rejects.toMatchObject({ status: 502 });
  expect(fetcher).toHaveBeenCalledTimes(3);
});
