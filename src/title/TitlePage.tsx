// A movie, series or book, over the list it was opened from.
import { useLocation, useNavigate, useParams } from "@solidjs/router";
import {
  createEffect,
  createMemo,
  createSignal,
  lazy,
  onSettled,
  Show,
  untrack,
  useContext,
} from "solid-js";
import ArrowLeft from "@lucide/solid/icons/arrow-left";
import { AppContext } from "../app/context";
import { listSearch } from "../browse/address";
import { createFetch } from "../lib/fetching";
import { itemKey, itemPath, type Book, type Title } from "../media";
import { isTitleSpace, SPACE_LABEL } from "../spaces";
import { Section } from "../ui/Status";
import { resolveTitle, seedItem, type Resolved } from "./resolve";

// A page loads the code of its own kind only.
const loadFilmView = () => import("./FilmView");
const loadBookView = () => import("./BookView");
const FilmView = lazy(loadFilmView);
const BookView = lazy(loadBookView);

export default function TitlePage() {
  const app = useContext(AppContext);
  const params = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const space = () => (isTitleSpace(params.space) ? params.space : "movies");
  const slug = () => params.id ?? "";
  // The view's code downloads while the title is looked up, not after.
  void (untrack(space) === "books" ? loadBookView() : loadFilmView());

  // The item a card link carried. It stays while tabs change the address.
  const seed = createMemo<Title | Book | undefined>(
    (previous) =>
      seedItem(location.state, space(), slug()) ??
      (previous && itemPath(previous) === "/" + space() + "/" + slug() ? previous : undefined),
    { equals: (a, b) => a === b || (!!a && !!b && itemKey(a) === itemKey(b)) },
  );
  const resolved = createFetch(async (signal): Promise<Resolved> => {
    const item = seed();
    const where = space();
    const id = slug();
    if (item) return { kind: "found", item };
    const language =
      where === "books" ? new URLSearchParams(location.search).get("language") : null;
    return resolveTitle(
      where,
      id,
      app.settings.keys(),
      signal,
      language && /^[a-z]{3}$/i.test(language) ? language : undefined,
    );
  });
  const found = () => {
    const result = resolved();
    return result.kind === "found" ? result.item : undefined;
  };
  const missing = () => {
    const result = resolved();
    return result.kind === "missing" ? result.message : undefined;
  };
  createEffect(
    () => {
      const result = resolved();
      return result.kind === "redirect" ? result.path + location.search : undefined;
    },
    (path) => {
      if (path) navigate(path, { replace: true });
    },
  );

  const listPath = () => "/" + space() + listSearch(location.search);
  function close() {
    // Opened from a card: going back restores the list's own history entry.
    if (seed() && window.history.length > 1) navigate(-1);
    else navigate(listPath());
  }
  onSettled(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !document.querySelector("dialog[open], :popover-open")
      )
        close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  // On phones the top row stays in view, and gains a background once the page scrolls under it.
  const [scrolled, setScrolled] = createSignal(false);
  return (
    <div
      data-title-page
      class="fixed inset-0 z-[45] isolate flex flex-col bg-deep [--edge:max(4vw,calc((100vw-1540px)/2))] max-md:[--edge:18px]"
      role="region"
      aria-label="Title"
    >
      <div
        class="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto wrap-anywhere overscroll-contain px-(--edge) pt-[22px] pb-[calc(var(--spacing-bar)+var(--spacing-video)+60px)] [scrollbar-color:#ffffff33_transparent] [scrollbar-width:thin] max-md:pt-[max(8px,env(safe-area-inset-top))]"
        onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 8)}
      >
        <div
          class={[
            "-ml-[10px] flex w-[min(100%+10px,740px)] items-center gap-2 rounded-xl transition-colors max-md:sticky max-md:top-0 max-md:z-10",
            scrolled() && "max-md:bg-deep/90 max-md:backdrop-blur-md",
          ]}
        >
          <button
            type="button"
            class="icon-btn text-white"
            aria-label="Back to the list"
            title="Back (Escape)"
            onClick={close}
          >
            <ArrowLeft size={22} />
          </button>
          <span class="flex-1 font-[550] text-[#ddd]">{SPACE_LABEL[space()]}</span>
        </div>
        <Section loading="Loading title…">
          <Show when={found()} keyed>
            {(item) =>
              item.kind === "book" ? <BookView book={item} /> : <FilmView title={item} />
            }
          </Show>
          <Show when={missing()}>
            {(message) => (
              <p role="alert" class="py-4 text-muted">
                {message()}
              </p>
            )}
          </Show>
        </Section>
      </div>
    </div>
  );
}
