import { createSignal, onSettled, createEffect, Show, useContext } from "solid-js";
import type { JSX } from "@solidjs/web";
import Settings from "@lucide/solid/icons/settings";
import { AppContext } from "../app/context";
import { useMobile } from "./mobile";
import Search from "@lucide/solid/icons/search";
import SlidersHorizontal from "@lucide/solid/icons/sliders-horizontal";
import Star from "@lucide/solid/icons/star";
import X from "@lucide/solid/icons/x";

/** Typing pauses this long before a search runs. Enter runs it at once. */
const SEARCH_DELAY = 450;

export function Toolbar(props: {
  heading: JSX.Element;
  /** Placeholder of the search box, such as "Search movies". */
  searchLabel: string;
  query: string;
  onQuery: (query: string) => void;
  favorites: boolean;
  onFavorites: () => void;
  /** Whether filters are set. Leave out to hide the filter button. */
  filtersActive?: boolean;
  onFilters?: () => void;
  /** Controls before the heading, such as a back button. */
  before?: JSX.Element;
  /** Controls after the heading. */
  after?: JSX.Element;
  /** Controls at the start of the tools on the right, such as a country picker. */
  tools?: JSX.Element;
  /** Read the current text even before the delayed catalog search runs. */
  searchTools?: (draft: () => string) => JSX.Element;
  scroller: () => HTMLDivElement;
  onCloseSearch?: () => void;
}) {
  const app = useContext(AppContext);
  const mobile = useMobile();
  const [hidden, setHidden] = createSignal(false);
  let input: HTMLInputElement | undefined;
  const [open, setOpen] = createSignal(false);
  // Address changes can open a search. Only Escape and Close should dismiss it.
  createEffect(
    () => props.query,
    (query) => {
      if (query) {
        setHidden(false);
        setOpen(true);
      }
    },
  );
  // The box's text follows the address until the person types.
  const [draft, setDraft] = createSignal(() => props.query);
  let timer: ReturnType<typeof setTimeout> | undefined;

  onSettled(() => {
    const list = props.scroller();
    let anchor = list.scrollTop;
    function onScroll() {
      // Clamp Safari bounce and accumulate small movements until direction is clear.
      const top = Math.max(0, Math.min(list.scrollTop, list.scrollHeight - list.clientHeight));
      if (!mobile()) return;
      if (top <= 0 || open()) setHidden(false);
      else if (top >= 52 && top - anchor >= 8) setHidden(true);
      else if (anchor - top >= 8) setHidden(false);
      else return;
      anchor = top;
    }
    list.addEventListener("scroll", onScroll);
    return () => list.removeEventListener("scroll", onScroll);
  });

  function commit(text: string) {
    clearTimeout(timer);
    if (text.trim() !== props.query) props.onQuery(text.trim());
  }
  function openSearch() {
    setHidden(false);
    setOpen(true);
    queueMicrotask(() => input?.focus());
  }
  function closeSearch() {
    setOpen(false);
    setDraft("");
    commit("");
    props.onCloseSearch?.();
  }

  onSettled(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.defaultPrevented || document.querySelector("dialog[open]"))
        return;
      const target = event.target;
      if (target instanceof Element && target.closest("input, textarea, select, [contenteditable]"))
        return;
      event.preventDefault();
      openSearch();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
    };
  });

  return (
    <div
      class={[
        "mx-auto flex h-[100px] w-[min(1440px,100%-96px)] shrink-0 items-center gap-2.5 max-md:absolute max-md:inset-x-0 max-md:top-0 max-md:z-20 max-md:h-(--toolbar-height) max-md:pt-[env(safe-area-inset-top)] max-md:w-full max-md:gap-1 max-md:bg-bg max-md:px-3 max-md:motion-safe:transition-transform",
        hidden() && !open() && "max-md:-translate-y-full max-md:has-[:focus-visible]:translate-y-0",
      ]}
    >
      {props.before}
      <Show
        when={open()}
        fallback={
          <>
            <h1 class="min-w-0 truncate text-[30px] font-[650] tracking-[-1.1px] max-md:text-[25px] max-sm:text-[21px]">
              {props.heading}
            </h1>
            {props.after}
          </>
        }
      >
        <form
          role="search"
          class="relative flex w-[clamp(200px,30vw,430px)] min-w-0 items-center max-md:flex-1"
          onSubmit={(event) => {
            event.preventDefault();
            commit(draft());
            input?.blur();
          }}
        >
          <input
            ref={input}
            type="search"
            enterkeyhint="search"
            maxlength="180"
            aria-label={props.searchLabel}
            placeholder={props.searchLabel}
            value={draft()}
            onInput={(event) => {
              const text = event.currentTarget.value;
              setDraft(text);
              clearTimeout(timer);
              timer = setTimeout(() => commit(text), SEARCH_DELAY);
            }}
            onKeyDown={(event) => event.key === "Escape" && closeSearch()}
            class="field h-11 min-w-0 flex-1 pr-11 text-base [&::-webkit-search-cancel-button]:hidden"
          />
          <button
            type="button"
            class="icon-btn absolute right-0"
            aria-label="Close search"
            onClick={closeSearch}
          >
            <X size={17} />
          </button>
        </form>
      </Show>
      <div
        class={[
          "ml-auto flex min-w-0 items-center gap-px",
          open() && props.searchTools !== undefined && "shrink-0",
        ]}
      >
        {open() && props.searchTools !== undefined
          ? props.searchTools(draft)
          : open() && mobile()
            ? null
            : props.tools}
        <Show when={!open()}>
          <button
            type="button"
            class="icon-btn"
            aria-label="Search"
            title="Search (/)"
            onClick={openSearch}
          >
            <Search size={20} />
          </button>
        </Show>
        <button
          type="button"
          class={["icon-btn", open() && "max-md:hidden"]}
          aria-label="Favorites"
          title="Favorites"
          aria-pressed={props.favorites ? "true" : "false"}
          onClick={() => props.onFavorites()}
        >
          <Star size={20} />
        </button>
        <Show when={(!open() || (!mobile() && props.searchTools === undefined)) && props.onFilters}>
          {(onFilters) => (
            <button
              type="button"
              class="icon-btn"
              aria-label="Filters"
              title="Filters"
              aria-pressed={props.filtersActive ? "true" : "false"}
              onClick={() => onFilters()()}
            >
              <SlidersHorizontal size={20} />
            </button>
          )}
        </Show>
        <Show when={!open()}>
          <button
            type="button"
            class="icon-btn md:hidden"
            aria-label="Settings"
            title="Settings"
            onClick={() => app.openSettings()}
          >
            <Settings size={22} />
          </button>
        </Show>
      </div>
    </div>
  );
}
