import { createRoot, createSignal, flush } from "solid-js";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { createBookmarkScroll } from "./bookmarkScroll";
import { lastOpenedIndex, mergeParts } from "../sources/discovery";

afterEach(() => vi.unstubAllGlobals());

function setup() {
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++id, callback);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => frames.delete(key));
  const [index, setIndex] = createSignal<number>();
  const reveal = vi.fn();
  const dispose = createRoot((stop) => {
    createBookmarkScroll(index, reveal);
    return stop;
  });
  flush();
  return {
    dispose,
    reveal,
    update: (value: number | undefined) => {
      setIndex(value);
      flush();
    },
    paint: () => {
      for (const callback of frames.values()) callback(0);
      frames.clear();
    },
  };
}

it("reveals a delayed archive bookmark at its visible index only once", () => {
  const view = setup();
  const book = { kind: "book", space: "books", id: "manga-7", name: "Example" } as const;
  const list = mergeParts(
    book,
    [{ name: "One", chapterNumber: 1 }],
    [{ id: "three", unit: "Chapter", number: 3, title: "Example Ch 3" }],
    3,
  );
  const saved = { archiveId: "three", volume: "Three", edition: "test", page: 2 };
  const row = list.readable[lastOpenedIndex(list.readable, saved)];
  view.update(list.rows.indexOf(row));
  view.paint();
  expect(view.reveal).toHaveBeenCalledWith(2);
  view.update(0);
  view.paint();
  expect(view.reveal).toHaveBeenCalledTimes(1);
  view.dispose();
});

it("does not scroll for an unopened title or after leaving the tab", () => {
  const view = setup();
  view.update(-1);
  view.update(3);
  view.paint();
  expect(view.reveal).not.toHaveBeenCalled();
  view.dispose();
  const reopened = setup();
  reopened.update(3);
  reopened.dispose();
  reopened.paint();
  expect(reopened.reveal).not.toHaveBeenCalled();
});
