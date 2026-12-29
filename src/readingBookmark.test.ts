import { expect, it, vi } from "vite-plus/test";
import { clearAll, readingBookmark } from "./storage";
vi.mock("idb-keyval", () => {
  const data = new Map<string, unknown>();
  return {
    createStore: () => data,
    get: async (key: string) => data.get(key),
    setMany: async (entries: [string, unknown][]) => {
      for (const [key, value] of entries) data.set(key, value);
    },
    clear: async () => data.clear(),
  };
});
it("keeps separate pages by book, language and format, and honors Clear all", async () => {
  const key = "OL1W/eng";
  const reader = readingBookmark(key);
  const scan = { edition: "edition1", volume: "Part 2", page: 12 };
  const text = { edition: "pg123", volume: "Project Gutenberg", page: 2 };
  await reader.save("scan", scan);
  await reader.save("text", text);
  const reopened = readingBookmark(key);
  expect(await reopened.last()).toBe("text");
  expect(await reopened.read("scan")).toEqual(scan);
  expect(await reopened.read("text")).toEqual(text);
  expect(await readingBookmark("OL1W/fre").last()).toBeUndefined();
  expect(await readingBookmark("OL2W/eng").last()).toBeUndefined();
  await clearAll();
  await reader.save("text", text);
  expect(await reopened.last()).toBeUndefined();
});
it("restores the manga chapter, page and direction independently per title", async () => {
  const position = {
    edition: "series",
    volume: "Chapter 3",
    chapter: "chapter-id",
    page: 19,
    rtl: false,
  };
  await readingBookmark("manga-701/").save("manga", position);
  expect(await readingBookmark("manga-701/").read("manga")).toEqual(position);
  expect(await readingBookmark("manga-702/").read("manga")).toBeUndefined();
});
