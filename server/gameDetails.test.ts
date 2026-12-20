import { afterEach, expect, it, vi } from "vite-plus/test";
import { gameDetails } from "./gameDetails";

const sha = "a".repeat(40);
const request = (hash = sha, pair = "") =>
  new Request("https://example.org/api/game-details", {
    method: "POST",
    headers: {
      ...(pair ? { Authorization: "Basic " + btoa(pair) } : {}),
      "X-Game-SHA1": hash,
      "X-Game-CRC32": "AABBCCDD",
    },
  });
const match = {
  metadata: [
    {
      objectType: "Game",
      status: "Mapped",
      source: "IGDB",
      immutableId: "123",
      link: "https://www.igdb.com/games/test",
    },
  ],
  attributes: [{ attributeName: "AIDescription", value: "Draft" }],
  publisher: { name: "Publisher" },
  signature: { game: { year: "1992" } },
};
afterEach(() => {
  vi.unstubAllGlobals();
});
it("rejects invalid hashes before contacting Hasheous", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect((await gameDetails(request("../bad"))).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});
it("tries CRC after a SHA-1 miss and returns keyless metadata", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(Response.json(match));
  vi.stubGlobal("fetch", fetch);
  const result = await gameDetails(request());
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    "https://hasheous.org/api/v1/Lookup/ByHash/sha1/" + sha,
    "https://hasheous.org/api/v1/Lookup/ByHash/crc/AABBCCDD",
  ]);
  expect(await result.json()).toEqual({
    igdb: match.metadata[0].link,
    aiDescription: "Draft",
    publisher: "Publisher",
    year: "1992",
  });
  expect(result.headers.get("cache-control")).toContain("no-store");
});
it("queries only the mapped IGDB game and retains the release year", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(match))
    .mockResolvedValueOnce(Response.json({ access_token: "bearer", expires_in: 3600 }))
    .mockResolvedValueOnce(
      Response.json([
        {
          id: 123,
          summary: "Summary",
          genres: [{ name: "Puzzle" }],
          game_modes: [{ name: "Co-op" }],
          franchises: [{ name: "Series" }],
          involved_companies: [{ developer: true, company: { name: "Studio" } }],
          total_rating: 82.5,
          total_rating_count: 3,
          first_release_date: 12345678,
          videos: [
            { name: "Gameplay", video_id: "aB123456_-0" },
            { name: "Invalid", video_id: "bad?url" },
          ],
          screenshots: [{ image_id: "abc" }, { image_id: "../bad" }],
        },
      ]),
    );
  vi.stubGlobal("fetch", fetch);
  const result = await gameDetails(request(sha, "app:secret"));
  fetch
    .mockResolvedValueOnce(Response.json(match))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  await gameDetails(request(sha, "app:changed"));
  expect(fetch.mock.calls[4][0]).toBe("https://id.twitch.tv/oauth2/token");
  expect(fetch.mock.calls.slice(0, 3).map(([, options]) => options.redirect)).toEqual([
    "manual",
    "manual",
    "manual",
  ]);
  expect(fetch.mock.calls[0][1].headers).toBeUndefined();
  expect(fetch.mock.calls[1][1].body.get("client_secret")).toBe("secret");
  expect(fetch.mock.calls[2][1].body).toContain("where id = 123;");
  expect(fetch.mock.calls[2][1].headers.Authorization).toBe("Bearer bearer");
  expect(await result.json()).toEqual({
    igdb: match.metadata[0].link,
    summary: "Summary",
    genres: "Puzzle",
    modes: "Co-op",
    franchises: "Series",
    developer: "Studio",
    publisher: "Publisher",
    year: "1992",
    rating: "83/100",
    videos: [{ name: "Gameplay", url: "https://www.youtube.com/watch?v=aB123456_-0" }],
    screenshots: ["https://images.igdb.com/igdb/image/upload/t_720p/abc.jpg"],
  });
});
it("keeps Hasheous information when Twitch refuses credentials", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json(match))
      .mockResolvedValueOnce(new Response(null, { status: 401 })),
  );
  const result = await gameDetails(request(sha, "app:bad"));
  expect(await result.json()).toMatchObject({
    publisher: "Publisher",
    aiDescription: "Draft",
    problem: expect.stringContaining("IGDB client ID"),
  });
});
it("returns empty metadata when neither hash matches", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 404 })));
  expect(await (await gameDetails(request())).json()).toEqual({});
});
