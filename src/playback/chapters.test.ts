import { createRoot, flush } from "solid-js";
import { expect, it, vi } from "vite-plus/test";
import type { Chapter } from "../media";
import { audioBookmark, bookPosition, clearAll } from "../storage";
import { createPlayer } from "./player";
vi.mock("idb-keyval", () => {
  const data = new Map<string, unknown>();
  return {
    createStore: () => data,
    get: async (key: string) => data.get(key),
    set: async (key: string, value: unknown) => data.set(key, value),
    del: async (key: string) => data.delete(key),
    clear: async () => data.clear(),
  };
});
const chapters: Chapter[] = ["a", "b", "c"].map((id, index, ids) => ({
  kind: "chapter",
  space: "books",
  bookId: "audiobooks-test",
  id,
  name: id,
  url: "https://archive.org/download/test/" + id,
  nextId: ids[index + 1],
}));
it("remembers one chapter per recording and clears it on completion", async () => {
  const [one, two, three] = chapters.map(audioBookmark);
  one.save(23.4);
  expect(await one.read()).toBe(23);
  one.finish();
  expect(await two.read()).toBe(0);
  two.save(63);
  expect(await bookPosition(chapters[0].bookId)).toEqual({ chapter: "b", seconds: 63 });
  expect(await one.read()).toBeUndefined();
  expect(await bookPosition("audiobooks-other")).toBeUndefined();
  two.finish();
  three.finish();
  expect(await bookPosition(chapters[0].bookId)).toBeUndefined();
  await clearAll();
  three.save(45);
  expect(await three.read()).toBeUndefined();
});
it("continues in order but never skips a failed chapter", () => {
  const player = createRoot(() =>
    createPlayer(
      () => [],
      () => ({ repeat: true, shuffle: true }),
    ),
  );
  player.playTrack(chapters[0], () => chapters);
  flush();
  player.trackEnded();
  flush();
  expect(player.now()).toMatchObject({ track: chapters[1], url: chapters[1].url });
  expect(player.trackFailed()).toBe(false);
  flush();
  expect(player.currentKey()).toBe("books/audiobooks-test/b");
  player.skip(1);
  flush();
  expect(player.hasNext()).toBe(false);
});
