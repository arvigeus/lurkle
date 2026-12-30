import { afterEach, expect, it, vi } from "vite-plus/test";
import { search } from "./youtube-music";

afterEach(() => vi.unstubAllGlobals());
it("uses the current web client and refreshes it once after rejection", async () => {
  let configs = 0;
  let searches = 0;
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "https://music.youtube.com") {
      expect(new Headers(init?.headers).get("User-Agent")).toContain("Mozilla");
      configs++;
      return new Response(
        `"INNERTUBE_CONTEXT_CLIENT_VERSION":"1.2026123${configs}.01.00","INNERTUBE_API_KEY":"public-key"`,
      );
    }
    searches++;
    if (typeof init?.body !== "string") throw new Error("Missing JSON body");
    const body = JSON.parse(init.body) as {
      context: { client: { clientVersion: string; gl: string } };
    };
    expect(body.context.client.gl).toBe("GB");
    expect(body.context.client.clientVersion).toContain(String(configs));
    expect(new URL(url).searchParams.get("key")).toBe("public-key");
    return searches === 1 ? new Response(null, { status: 403 }) : Response.json({});
  });
  vi.stubGlobal("fetch", fetcher);
  expect(await search("songs", "test", "GB")).toEqual({ rows: [], cursor: null });
  expect(configs).toBe(2);
  expect(searches).toBe(2);
});
