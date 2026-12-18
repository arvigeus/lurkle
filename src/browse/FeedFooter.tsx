import { createEffect, Match, onSettled, Switch } from "solid-js";
import type { FeedStatus } from "./feed";

interface FeedLike {
  items: () => readonly unknown[];
  status: () => FeedStatus;
  error: () => string;
  more: () => void;
  retry: () => void;
  keepSearching: () => void;
}

/**
 * The end of a list: loads the next page as it comes near the viewport, and says
 * why nothing more appears.
 */
export function FeedFooter(props: { feed: FeedLike; loading: string; empty: string }) {
  let sentinel!: HTMLDivElement;
  let observer: IntersectionObserver | undefined;
  onSettled(() => {
    observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && props.feed.more(), {
      rootMargin: "480px",
    });
    observer.observe(sentinel);
    return () => observer?.disconnect();
  });
  // Observing again reports whether the end is still in view after a page lands.
  createEffect(
    () => props.feed.status(),
    (status) => {
      if (status !== "idle" || !observer) return;
      observer.unobserve(sentinel);
      observer.observe(sentinel);
    },
  );
  return (
    <div
      ref={sentinel}
      class="flex min-h-24 flex-col items-center justify-center gap-3 py-6 text-center text-muted"
      role="status"
    >
      <Switch>
        <Match when={props.feed.status() === "loading"}>
          <span class="animate-pulse">
            {props.feed.items().length ? "Loading more…" : props.loading}
          </span>
        </Match>
        <Match when={props.feed.status() === "error"}>
          <span>{props.feed.error()}</span>
          <button type="button" class="btn btn-primary" onClick={() => props.feed.retry()}>
            Retry
          </button>
        </Match>
        <Match when={props.feed.status() === "stalled"}>
          <span>Nothing new matched in the last pages.</span>
          <button type="button" class="btn" onClick={() => props.feed.keepSearching()}>
            Keep searching
          </button>
        </Match>
        <Match when={props.feed.status() === "end" && !props.feed.items().length}>
          <span>{props.empty}</span>
        </Match>
      </Switch>
    </div>
  );
}
