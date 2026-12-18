import { createRoot, flush } from "solid-js";
import { describe, expect, it, vi } from "vite-plus/test";
import type { Page } from "../sources/types";
import { createFeed, type Cursor } from "./feed";

type Load = (cursor: Cursor | undefined, signal: AbortSignal) => Promise<Page<string>>;

/** A feed in its own root, with a way to end it as a view would. */
function start(load: Load, absorb?: (items: string[], item: string) => string[] | undefined) {
  let dispose!: () => void;
  const feed = createRoot((end) => {
    dispose = end;
    return createFeed(load, { key: (x) => x, absorb });
  });
  flush();
  return { feed, dispose };
}

const settle = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  flush();
};

describe("createFeed", () => {
  it("loads pages in order and ends with the list", async () => {
    const load = vi.fn<Load>(async (cursor) =>
      cursor === undefined ? { items: ["a", "b"], next: 2 } : { items: ["c"] },
    );
    const { feed } = start(load);
    await settle();
    expect(feed.items()).toEqual(["a", "b"]);
    expect(feed.status()).toBe("idle");
    feed.more();
    feed.more();
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    expect(feed.items()).toEqual(["a", "b", "c"]);
    expect(feed.status()).toBe("end");
  });

  it("drops repeated items and folds absorbed ones", async () => {
    const { feed } = start(
      async () => ({ items: ["a", "a", "b2"] }),
      (items, item) =>
        item === "b2" && items.includes("a")
          ? [...items.filter((x) => x !== "a"), "ab"]
          : undefined,
    );
    await settle();
    expect(feed.items()).toEqual(["ab"]);
  });

  it("cancels its request when the view goes away, and ignores a late answer", async () => {
    let signal: AbortSignal | undefined;
    let answer!: (page: Page<string>) => void;
    const { feed, dispose } = start((_, s) => {
      signal = s;
      return new Promise((resolve) => (answer = resolve));
    });
    dispose();
    expect(signal?.aborted).toBe(true);
    answer({ items: ["late"] });
    await settle();
    expect(feed.items()).toEqual([]);
  });

  it("reports a failure and retries the same page", async () => {
    let fail = true;
    const { feed } = start(async () => {
      if (fail) throw new Error("offline");
      return { items: ["a"] };
    });
    await settle();
    expect(feed.status()).toBe("error");
    expect(feed.error()).not.toBe("");
    fail = false;
    feed.retry();
    await settle();
    expect(feed.items()).toEqual(["a"]);
  });

  it("stops after several empty pages until asked to keep searching", async () => {
    vi.useFakeTimers();
    try {
      const load = vi.fn<Load>(async (cursor) => ({ items: [], next: Number(cursor ?? 0) + 1 }));
      const { feed } = start(load);
      for (let i = 0; i < 10; i++) {
        await settle();
        vi.advanceTimersByTime(300);
      }
      expect(feed.status()).toBe("stalled");
      const calls = load.mock.calls.length;
      expect(calls).toBe(5);
      feed.keepSearching();
      await settle();
      expect(load.mock.calls.length).toBe(calls + 1);
    } finally {
      vi.useRealTimers();
    }
  });
});
