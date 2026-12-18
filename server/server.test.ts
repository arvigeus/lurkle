import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { route } from "./index";
import { handleMal, malPath, readClient } from "./mal";
import { parseMusicRequest } from "./music";
import { PublicError } from "./respond";
import { listRow, rowsFrom } from "./youtube-music";

const params = (query: string) => new URLSearchParams(query);
const status = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return error instanceof PublicError ? error.status : "other";
  }
  return "ok";
};

describe("music requests", () => {
  it("names each lookup by a canonical key, whatever the order or extras", () => {
    const a = parseMusicRequest(params("view=search&type=songs&q=daft+punk&region=bg&utm=1"));
    const b = parseMusicRequest(params("q=daft+punk&region=BG&type=songs&view=search"));
    expect(a.key).toBe(b.key);
    expect(a.key).not.toContain("utm");
  });

  it.each([
    "view=proxy",
    "view=search&type=videos&q=x",
    "view=search&type=songs&q=",
    "view=search&type=songs&q=" + "x".repeat(181),
    "view=top&region=USA",
    "view=collection&kind=artists&id=https://evil.example&type=songs",
    "view=collection&kind=albums&id=UCxxxxxxxxxxxxxxxxxxxxxx&type=songs",
    "view=top&cursor=short",
  ])("refuses %s", (query) => {
    expect(status(() => parseMusicRequest(params(query)))).toBe(400);
  });

  it("caches genres longer than lists", () => {
    expect(parseMusicRequest(params("view=genres")).seconds).toBeGreaterThan(
      parseMusicRequest(params("view=top")).seconds,
    );
  });
});

describe("MyAnimeList lookups", () => {
  it("builds only fixed API paths", () => {
    expect(malPath({ id: 5114 })).toMatch(/^anime\/5114\?fields=/);
    expect(malPath({ search: " fma ", offset: 100 })).toMatch(
      /^anime\?fields=.*&limit=100&offset=100&q=fma$/,
    );
    expect(malPath({ ranking: "tv" })).toMatch(/^anime\/ranking\?.*ranking_type=tv/);
  });

  it.each([
    null,
    [],
    {},
    { id: -1 },
    { id: "1/../../x" },
    { ranking: "users" },
    { search: "a" },
    { search: "x", offset: -1 },
  ])("refuses %j", (input) => {
    expect(status(() => malPath(input))).toBe(400);
  });

  it("accepts only client IDs of a plain shape", () => {
    expect(readClient({ client: "abc_123-DEF" })).toBe("abc_123-DEF");
    expect(status(() => readClient({ client: "a\r\nX-Evil: 1" }))).toBe(400);
  });
});

describe("the MyAnimeList endpoint", () => {
  afterEach(() => vi.unstubAllGlobals());
  const post = (body: string) =>
    new Request("https://lurkle.example/api/mal", { method: "POST", body });

  it("sends the client ID only to MyAnimeList, without following redirects, and answers privately", async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ id: 1 }));
    vi.stubGlobal("fetch", fetch);
    const response = await handleMal(post(JSON.stringify({ client: "secret", id: 1 })));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(new URL(url ?? "").origin).toBe("https://api.myanimelist.net");
    expect(init?.redirect).toBe("manual");
  });

  it("treats a redirect as a failure and keeps the client ID out of logs", async () => {
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response(null, { status: 302, headers: { Location: "https://evil.example" } }),
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await handleMal(post(JSON.stringify({ client: "secret", id: 1 })));
    expect(response.status).toBe(502);
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
    expect(await response.text()).not.toContain("secret");
    log.mockRestore();
  });

  it("refuses large bodies and other methods", async () => {
    expect((await handleMal(post("x".repeat(2000)))).status).toBe(413);
    expect((await handleMal(new Request("https://lurkle.example/api/mal"))).status).toBe(405);
  });
});

describe("routing", () => {
  it.each(["/api/music", "/api/mal"])("throttles %s before dispatch", async (path) => {
    const limit = vi.fn().mockResolvedValue({ success: false });
    const request = new Request("https://lurkle.example" + path + "?q=test", {
      headers: { "CF-Connecting-IP": "192.0.2.1", "X-Forwarded-For": "192.0.2.2" },
    });
    const response = await route(request, vi.fn(), { limit });
    expect(limit).toHaveBeenCalledExactlyOnceWith({ key: path + ":192.0.2.1" });
    expect(response.status).toBe(429);
    expect(response.headers.get("X-Lurkle-Limit")).toBe("minute");
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(response.headers.get("Cache-Control")).toContain("no-store");
  });

  it("passes allowed requests on to the handler", async () => {
    const request = new Request("https://lurkle.example/api/mal");
    const response = await route(request, vi.fn(), {
      limit: vi.fn().mockResolvedValue({ success: true }),
    });
    expect(response.status).toBe(405);
  });

  it("answers only its endpoints", async () => {
    const response = await route(
      new Request("https://lurkle.example/api/proxy?url=https://evil.example"),
      () => undefined,
      { limit: vi.fn() },
    );
    expect(response.status).toBe(404);
  });
});

const song = {
  flexColumns: [
    {
      musicResponsiveListItemFlexColumnRenderer: {
        text: {
          runs: [
            {
              text: "Get Lucky",
              navigationEndpoint: { watchEndpoint: { videoId: "5NV6Rdv1a3I" } },
            },
          ],
        },
      },
    },
    {
      musicResponsiveListItemFlexColumnRenderer: {
        text: {
          runs: [
            { text: "Daft Punk" },
            { text: " • " },
            {
              text: "Random Access Memories",
              navigationEndpoint: {
                browseEndpoint: {
                  browseId: "MPREb_abcd",
                  browseEndpointContextSupportedConfigs: {
                    browseEndpointContextMusicConfig: { pageType: "MUSIC_PAGE_TYPE_ALBUM" },
                  },
                },
              },
            },
            { text: " • " },
            { text: "6:09" },
          ],
        },
      },
    },
  ],
  thumbnail: {
    musicThumbnailRenderer: {
      thumbnail: { thumbnails: [{ url: "https://lh3.example/a=w60-h60" }] },
    },
  },
};

describe("YouTube Music rows", () => {
  it("reads a song row", () => {
    expect(listRow(song)).toEqual({
      type: "songs",
      videoId: "5NV6Rdv1a3I",
      name: "Get Lucky",
      artist: "Daft Punk",
      album: "Random Access Memories",
      durationMs: 369000,
      art: "https://lh3.example/a=w400-h400",
    });
  });

  it("skips rows that are unavailable or malformed", () => {
    expect(
      listRow({
        ...song,
        musicItemRendererDisplayPolicy: "MUSIC_ITEM_RENDERER_DISPLAY_POLICY_GREY_OUT",
      }),
    ).toBeUndefined();
    expect(
      rowsFrom([{ musicResponsiveListItemRenderer: { flexColumns: "nope" } }, 42, null]),
    ).toEqual([]);
  });
});
