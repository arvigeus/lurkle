import { afterEach, expect, it, vi } from "vite-plus/test";
import { ApiLimitError, request } from "./http";

afterEach(() => vi.unstubAllGlobals());

it.each(["/api/music?view=top", "/api/mal"])(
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
