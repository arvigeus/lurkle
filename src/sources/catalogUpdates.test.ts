import { afterEach, expect, it, vi } from "vite-plus/test";
import { clearCooldowns } from "../lib/cooldown";
import { browseAudiobooks } from "./appleAudiobooks";
import { appleAudioRef, appleAudioDetails } from "./appleAudiobooks";
import { concerts } from "./concerts";
import { providerSpaceOf } from "../providers/title";

afterEach(() => {
  vi.unstubAllGlobals();
  clearCooldowns();
  vi.useRealTimers();
});
it("includes store audiobooks even when the public collection has no recording", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      Response.json(
        url.includes("country=BG")
          ? []
          : url.startsWith("/api/audiobooks")
            ? [
                {
                  id: 123,
                  name: "The Martian (Unabridged)",
                  author: "Andy Weir",
                  link: "https://books.apple.com/us/audiobook/example/id123",
                },
              ]
            : { response: { docs: [], numFound: 0 } },
      ),
    ),
  );
  const signal = new AbortController().signal;
  const page = await browseAudiobooks("The Martian", 1, {}, signal, "BG");
  const book = page.items[0];
  expect(book.id).toBe("appleaudio-US-123");
  expect(providerSpaceOf(book)).toBe("audiobooks");
  expect(appleAudioRef(book.id)).toEqual({ country: "US", id: "123" });
  expect((await appleAudioDetails(book.id, signal))?.book.name).toBe("The Martian");
});
it("sorts concerts by date and scopes artist searches", async () => {
  const fetcher = vi.fn(async (_url: string) =>
    Response.json({ response: { docs: [], numFound: 0 } }),
  );
  vi.stubGlobal("fetch", fetcher);
  await concerts("Example", 1, new AbortController().signal, "artist");
  const params = new URL(fetcher.mock.calls[0][0]).searchParams;
  expect(params.get("sort[]")).toBe("date desc");
  expect(params.get("q")).toContain('creator:"Example"');
  expect(params.get("q")).not.toContain("venue:");
});
it("opens Project Hail Mary from The Martian results without a lookup and reuses matches during Apple throttling", async () => {
  const row = {
    id: 1565808256,
    name: "Project Hail Mary (Unabridged)",
    author: "Andy Weir",
    description: "<p>A mission</p>",
  };
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json([row]))
    .mockResolvedValueOnce(
      new Response(null, { status: 429, headers: { "X-Lurkle-Limit": "apple" } }),
    );
  vi.stubGlobal("fetch", fetcher);
  const signal = new AbortController().signal;
  const page = await browseAudiobooks("the martian", 1, {}, signal, "CA");
  const id = page.items[0].id;
  expect((await appleAudioDetails(id, signal))?.overview).toBe("A mission");
  expect((await browseAudiobooks(" The   Martian ", 1, {}, signal, "CA")).items).toEqual(
    page.items,
  );
  expect(fetcher).toHaveBeenCalledTimes(1);
  const notify = vi.fn();
  expect(
    (await browseAudiobooks("project hail mary", 1, {}, signal, "CA", "title", notify)).items,
  ).toEqual(page.items);
  expect(notify).toHaveBeenCalledWith(expect.stringContaining("recent results"));
  expect((await browseAudiobooks("hail mary", 1, {}, signal, "CA")).items).toEqual(page.items);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("keeps a chart entry usable after a failed lookup and retries uncached errors", async () => {
  const row = { id: 456, name: "Chart example" };
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json([row]))
    .mockResolvedValueOnce(new Response(null, { status: 502 }))
    .mockResolvedValueOnce(Response.json([{ ...row, description: "Found" }]));
  vi.stubGlobal("fetch", fetcher);
  const signal = new AbortController().signal;
  const id = (await browseAudiobooks("", 1, {}, signal, "GB")).items[0].id;
  expect((await appleAudioDetails(id, signal))?.book.name).toBe(row.name);
  expect((await appleAudioDetails(id, signal))?.overview).toBe("Found");
  expect((await appleAudioDetails(id, signal))?.overview).toBe("Found");
  expect(fetcher).toHaveBeenCalledTimes(3);
});
