// A movie, series or book, over the list it was opened from.
import { useLocation, useNavigate, useParams } from "@solidjs/router";
import { createEffect, createMemo, lazy, onSettled, Show, untrack, useContext } from "solid-js";
import { periodicalBook } from "../sources/periodicals";
import { TitleFrame } from "./TitleFrame";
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
    if (where === "books" && id.startsWith("subscription-")) {
      const series = app.settings
        .providerList()
        ?.periodicals?.find((row) => "subscription-" + row.id === id);
      return series
        ? { kind: "found", item: periodicalBook(series) }
        : { kind: "missing", message: "This periodical is no longer in your subscription." };
    }
    // A favorite or history entry cannot tell us whether the local file still exists.
    if (item && !(where === "books" && id.startsWith("local-"))) return { kind: "found", item };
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

  return (
    <TitleFrame label="Title" space={SPACE_LABEL[space()]} close={close}>
      <Section loading="Loading title…">
        <Show when={found()} keyed>
          {(item) => (item.kind === "book" ? <BookView book={item} /> : <FilmView title={item} />)}
        </Show>
        <Show when={missing()}>
          {(message) => (
            <p role="alert" class="py-4 text-muted">
              {message()}
            </p>
          )}
        </Show>
      </Section>
    </TitleFrame>
  );
}
