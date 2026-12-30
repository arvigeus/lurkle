import { afterEach, expect, it, vi } from "vite-plus/test";
import { browseAudiobooks } from "./appleAudiobooks";
import { appleAudioRef, appleAudioDetails } from "./appleAudiobooks";
import { concerts } from "./concerts";
import { providerSpaceOf } from "../providers/title";

afterEach(() => vi.unstubAllGlobals());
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
