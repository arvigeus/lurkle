// Pieces shared by the film, game and book views of a title page.
import { useSearchParams } from "@solidjs/router";
import { createSignal, For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { secure } from "../lib/url";
import { param } from "../browse/address";
import { createBackdrop, type BackdropProps } from "./backdrop";
import type { Book, Title } from "../media";
import { FavoriteButton } from "../ui/FavoriteButton";

/** Tab, season and episode, from the address. */
export function useTitleAddress() {
  const [search, setSearch] = useSearchParams();
  const number = (key: string) => {
    const n = Number(param(search, key));
    return Number.isSafeInteger(n) && n > 0 ? n : undefined;
  };
  return {
    tab: () => param(search, "tab"),
    season: () => number("season"),
    episode: () => number("episode"),
    // Tabs replace the history entry, so Back leaves the title in one step.
    set: (values: Record<string, string | number | undefined>) =>
      setSearch(values, { replace: true, scroll: false }),
  };
}

/** The width of everything on a title page, left of the backdrop's subject. */
export const COLUMN = "w-[min(64vw,760px)] max-md:w-full";

/**
 * The image behind a title page, darkened where the text sits. A poster stands in for a
 * missing backdrop, faded in from the right.
 */
export function Backdrop(props: BackdropProps) {
  let layer!: HTMLDivElement;
  createBackdrop(() => layer, props);
  return (
    <div class="pointer-events-none fixed inset-0 -z-10" aria-hidden="true">
      <div ref={layer} class="title-backdrop absolute inset-0" />
      <div class="title-shade absolute inset-0" />
    </div>
  );
}

export function Hero(props: {
  item: Title | Book | { kind: "game"; name: string };
  /** A Backdrop; none leaves the page plain. */
  backdrop?: JSX.Element;
  info: JSX.Element;
  actions: JSX.Element;
  extra?: JSX.Element;
  /** In place of the name, such as the title's logo. */
  heading?: JSX.Element;
}) {
  return (
    <header
      class={[
        COLUMN,
        "pt-[clamp(20px,4vh,65px)] [text-shadow:0_2px_10px_#0007] max-md:pt-[min(13dvh,26vw)]",
      ]}
    >
      {props.backdrop}
      <div
        class={[
          "mb-[18px] flex items-end max-md:mb-3",
          props.item.kind !== "book"
            ? "min-h-[clamp(90px,16vh,172px)] max-md:min-h-24"
            : "min-h-[clamp(68px,13vh,152px)] max-md:min-h-[60px]",
        ]}
      >
        <h1 class="w-full min-w-0 max-w-full text-[clamp(36px,4.3vw,72px)] leading-[1.05] font-bold tracking-[-0.04em] text-balance">
          {props.heading ?? props.item.name}
        </h1>
      </div>
      <div class="min-h-[1.7em] leading-[1.7] text-[#dadce0] max-md:text-sm">{props.info}</div>
      {props.extra}
      <div class="my-5 flex flex-wrap items-center gap-2 max-[420px]:gap-1 max-[420px]:[&_.btn]:px-2 max-md:mt-3.5 max-md:mb-1.5">
        {props.actions}
        {props.item.kind !== "game" && <FavoriteButton item={props.item} class={ACTION_ICON} />}
      </div>
    </header>
  );
}

/** A square button beside the main action. */
export const ACTION_ICON = "size-10 bg-white/9 text-white backdrop-blur-md hover:bg-white/15";

export function Tabs<T extends string>(props: {
  tabs: T[];
  labels: Record<T, JSX.Element>;
  current: T;
  onChange: (tab: T) => void;
}) {
  return (
    <div
      role="tablist"
      class={[
        COLUMN,
        "mb-[15px] flex gap-5 overflow-x-auto border-b border-white/16 [scrollbar-width:none] max-md:gap-[18px] max-[460px]:gap-[13px]",
      ]}
    >
      <For each={props.tabs}>
        {(tab) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === props.current ? "true" : "false"}
            onClick={() => props.onChange(tab)}
            class="shrink-0 border-b-2 border-transparent px-px py-2.5 font-[550] text-[#cdcdd1] hover:text-white aria-selected:border-current aria-selected:text-accent max-[460px]:text-sm"
          >
            {props.labels[tab]}
          </button>
        )}
      </For>
    </div>
  );
}

/** Text of an overview or a plot. */
export const PROSE =
  "text-base leading-[1.65] text-pretty whitespace-pre-line text-[#ebeaf0] max-md:text-[15px]";

/** A labelled line, such as the directors. Several values sit side by side. */
export function Fact(props: {
  label: string;
  value: string | number | readonly JSX.Element[] | undefined;
}) {
  const values = () => {
    const value = props.value;
    return Array.isArray(value) ? value : value === undefined || value === "" ? [] : [value];
  };
  return (
    <Show when={values().length}>
      <div class="my-1.5 flex items-baseline gap-3">
        <dt class="min-w-[94px] shrink-0 text-sm text-[#b6b7be] max-md:min-w-[78px]">
          {props.label}
        </dt>
        <dd class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <For each={values()}>{(value) => <span>{value}</span>}</For>
        </dd>
      </div>
    </Show>
  );
}

/** The title's logo once it has loaded; its name until then or if it fails. */
export function Logo(props: { src: string | undefined; name: string }) {
  const [loaded, setLoaded] = createSignal(() => (props.src, false));
  return (
    <span class="relative block">
      <Show when={secure(props.src)}>
        {(src) => (
          <img
            src={src()}
            alt={props.name}
            onLoad={() => setLoaded(true)}
            class={
              loaded()
                ? "absolute bottom-0 left-0 block max-h-[clamp(90px,16vh,172px)] w-auto max-w-[min(100%,500px)] object-contain drop-shadow-[0_3px_12px_#0007] max-md:max-h-24 max-md:max-w-[88%]"
                : "hidden"
            }
          />
        )}
      </Show>
      {/* Keep the text height for names that wrap beyond the logo area. */}
      <span class={loaded() ? "invisible" : undefined}>{props.name}</span>
    </span>
  );
}
