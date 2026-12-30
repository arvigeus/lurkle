import { afterEach, expect, it, vi } from "vite-plus/test";
import { clearCooldowns } from "../lib/cooldown";
import { ApiLimitError, request } from "./http";

afterEach(() => {
  vi.unstubAllGlobals();
  clearCooldowns();
  vi.useRealTimers();
});

it.each(["/api/music?view=top", "/api/mal", "/api/audiobooks?q=example"])(
  "recognizes Lurkle’s minute limit on %s",
  async (url) => {
    vi.stubGlobal(
      "fetch",
      async () => new Response(null, { status: 429, headers: { "X-Lurkle-Limit": "minute" } }),
    );
    await expect(request(url)).rejects.toThrow("Try again in a minute");
  },
);

it.each([
  [429, "error code: 1027"],
  [503, "<h1>Error <span>1027</span></h1>"],
  [429, '{"errors":[{"code":1027}]}'],
] as const)("reports the daily reset for HTTP %i with %s", async (status, body) => {
  vi.stubGlobal("fetch", async () => new Response(body, { status }));
  await expect(request("/api/mal")).rejects.toMatchObject({
    status,
    message: expect.stringContaining("It resets at 00:00 UTC"),
  });
});

it("does not infer a specific limit from an unmarked 429", async () => {
  vi.stubGlobal(
    "fetch",
    async () => new Response("Ray ID: 1027", { status: 429, headers: { "Retry-After": "60" } }),
  );
  await expect(request("/api/music?view=top")).rejects.toThrow("If the daily limit was reached");
});

it("keeps third-party rate limits separate", async () => {
  vi.stubGlobal("fetch", async () => new Response("Error 1027", { status: 429 }));
  await expect(request("https://example.org/api/music")).rejects.not.toBeInstanceOf(ApiLimitError);
});
it("identifies Apple rate limits without suggesting a Cloudflare reset", async () => {
  vi.stubGlobal(
    "fetch",
    async () =>
      new Response(null, {
        status: 429,
        headers: { "X-Lurkle-Limit": "apple", "Retry-After": "35" },
      }),
  );
  await expect(request("/api/audiobooks?q=example")).rejects.toThrow(/Apple Books.*35 seconds/);
});

it.each(["apple", "minute"])("scopes a %s cooldown to the affected requests", async (limit) => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(null, {
        status: 429,
        headers: { "X-Lurkle-Limit": limit, "Retry-After": "30" },
      }),
    )
    .mockResolvedValue(new Response());
  vi.stubGlobal("fetch", fetcher);
  await expect(request("/api/audiobooks?q=test")).rejects.toThrow();
  await expect(request("/api/audiobooks?id=25")).rejects.toThrow();
  if (limit === "apple")
    await expect(request("/api/podcasts?q=test")).rejects.toThrow(/Apple Podcasts/);
  else await request("/api/podcasts?q=test");
  await request("/api/mal");
  expect(fetcher).toHaveBeenCalledTimes(limit === "apple" ? 2 : 3);
});

it("pauses all Worker routes until midnight UTC on a confirmed daily limit", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-01-01T23:59:58Z"));
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response("Error 1027", { status: 429 }))
    .mockResolvedValue(new Response());
  vi.stubGlobal("fetch", fetcher);
  await expect(request("/api/music")).rejects.toThrow(/daily/);
  await expect(request("/api/mal")).rejects.toThrow(/daily/);
  await request("https://other.example/search");
  vi.advanceTimersByTime(2000);
  await request("/api/music");
  expect(fetcher).toHaveBeenCalledTimes(3);
});
