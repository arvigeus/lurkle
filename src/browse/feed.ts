// A list that loads page by page. One feed serves one selection: a new search
// or filter creates a new feed, and disposing the old one cancels its request.
import { createSignal, onSettled } from "solid-js";
import { describeError } from "../lib/http";
import type { Page } from "../sources/types";

export type Cursor = number | string;

/**
 * `loading` while a page is on its way, `idle` when more can load, `end` when the
 * list is complete, `stalled` after several pages in a row added nothing.
 */
export type FeedStatus = "loading" | "idle" | "end" | "stalled" | "error";

/** Client-side filters can empty whole pages. This many load by themselves. */
const MAX_EMPTY_PAGES = 4;

export interface FeedOptions<T> {
  /** Identity of an item; a repeated item is dropped. */
  key: (item: T) => string;
  /** Fold a new item into the list instead of appending it, such as another stream of a station. */
  absorb?: (items: T[], item: T) => T[] | undefined;
}

export type Feed<T> = ReturnType<typeof createFeed<T>>;

export function createFeed<T>(
  load: (cursor: Cursor | undefined, signal: AbortSignal) => Promise<Page<T>>,
  options: FeedOptions<T>,
) {
  const [items, setItems] = createSignal<T[]>([]);
  const [status, setStatusSignal] = createSignal<FeedStatus>("loading");
  const [error, setError] = createSignal("");
  const controller = new AbortController();
  const seen = new Set<string>();
  // Reads of a signal lag its writes until the next flush, so the feed keeps its
  // own copies of the list and the status for decisions.
  let current: T[] = [];
  let state: FeedStatus = "loading";
  const setStatus = (value: FeedStatus) => {
    state = value;
    setStatusSignal(value);
  };
  let next: Cursor | undefined;
  let emptyPages = 0;

  async function fetchPage(cursor: Cursor | undefined) {
    setStatus("loading");
    try {
      const page = await load(cursor, controller.signal);
      if (controller.signal.aborted) return;
      let list = current;
      let added = 0;
      for (const item of page.items) {
        const key = options.key(item);
        if (seen.has(key)) continue;
        seen.add(key);
        const absorbed = options.absorb?.(list, item);
        if (absorbed) list = absorbed;
        else {
          list = [...list, item];
          added++;
        }
      }
      current = list;
      setItems(list);
      next = page.next;
      if (next === undefined) return setStatus("end");
      if (added) {
        emptyPages = 0;
        return setStatus("idle");
      }
      if (++emptyPages > MAX_EMPTY_PAGES) return setStatus("stalled");
      // Let a sparse filter look further, at a polite pace.
      setTimeout(() => !controller.signal.aborted && void fetchPage(next), 250);
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError(describeError(reason, "Couldn’t reach the catalog."));
      setStatus("error");
    }
  }

  onSettled(() => {
    void fetchPage(undefined);
    return () => controller.abort();
  });

  return {
    items,
    status,
    error,
    /** Load the next page, unless one is loading or the list has ended. */
    more() {
      if (state === "idle") void fetchPage(next);
    },
    /** Try the failed page again. */
    retry: () => void fetchPage(current.length ? next : undefined),
    /** Continue past pages that added nothing. */
    keepSearching() {
      emptyPages = 0;
      void fetchPage(next);
    },
  };
}
