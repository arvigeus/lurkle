import { afterEach, expect, it, vi } from "vite-plus/test";
import { serviceFetch, clearCooldowns } from "./cooldown";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  clearCooldowns();
});

it.each([
  [503, "Thu, 01 Jan 2026 00:00:07 GMT", 7],
  [429, "15", 15],
  [429, "invalid", 60],
  [429, null, 60],
  [502, null, 0],
  [429, "0", 0],
] as const)("honors HTTP %i with Retry-After %s", async (status, value, seconds) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(null, { status, headers: value ? { "Retry-After": value } : {} }),
    )
    .mockResolvedValue(new Response());
  vi.stubGlobal("fetch", fetcher);
  await serviceFetch("https://example.org/search");
  await serviceFetch("https://other.example/search");
  if (seconds) {
    vi.advanceTimersByTime(seconds * 1000 - 1);
    const blocked = await serviceFetch("https://example.org/item");
    expect(blocked.headers.get("Retry-After")).toBe("1");
    expect(fetcher).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1);
  }
  expect((await serviceFetch("https://example.org/item")).ok).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(3);
});
