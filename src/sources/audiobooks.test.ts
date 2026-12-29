import { afterEach, it, expect, vi } from "vite-plus/test";
import { audiobookChapters } from "./audiobooks";
import type { Book } from "../media";
const book: Book = { kind: "book", space: "books", id: "audiobooks-example", name: "Example" };
afterEach(() => vi.unstubAllGlobals());
function files(result: unknown[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ result })),
  );
  return audiobookChapters(book, new AbortController().signal);
}
it("orders numbered chapters, prefers original MP3s and encodes file paths", async () => {
  const list = await files([
    { name: "a.mp3", track: "10/10", length: "2:03:04" },
    { name: "z_64kb.mp3", original: "disc/z #2.mp3", source: "derivative" },
    {
      name: "disc/z #2.mp3",
      track: "2/10",
      source: "original",
      length: "60.75",
      title: "Part two",
    },
    { name: "z.mp3", original: "disc/z #2.mp3", source: "derivative" },
    { name: "private.mp3", private: "true" },
    { name: "../unsafe.mp3" },
    { name: "cover.jpg" },
  ]);
  expect(list).toHaveLength(2);
  expect(list[0]).toMatchObject({
    name: "Part two",
    durationMs: 60750,
    nextId: "a.mp3",
    url: "https://archive.org/download/example/disc/z%20%232.mp3",
  });
  expect(list[1].durationMs).toBe(7384000);
  expect(list[1].nextId).toBeUndefined();
});
it("sorts unnumbered files naturally and accepts derived MP3s", async () => {
  const list = await files([{ name: "10.mp3" }, { name: "2.mp3", original: "2.wav" }]);
  expect(list.map((row) => row.id)).toEqual(["2.mp3", "10.mp3"]);
});
