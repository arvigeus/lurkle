import { CatalogPicker } from "./CatalogPicker";
// Movies, Series and Books: a grid of titles, and the title page above it.
import {
  useLocation,
  useMatch,
  useParams,
  useSearchParams,
  type RouteSectionProps,
} from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, lazy, Show, useContext } from "solid-js";
import Plus from "@lucide/solid/icons/plus";
import Check from "@lucide/solid/icons/check";
import ChevronDown from "@lucide/solid/icons/chevron-down";
import { archiveShelf } from "../lib/bookIds";
import { AppContext } from "../app/context";
import { bookSearchProviders, bookSearchUrl } from "../providers/provider";
import { Menu, MenuItem } from "../ui/Menu";
import { itemKey } from "../media";
import { isFilmSpace, isTitleSpace, SPACE_LABEL, type TitleSpace } from "../spaces";
import { asFilters, listSearch, param, rememberedSearch, sameJson } from "./address";
import { CountryPicker } from "./CountryPicker";
import { createFeed } from "./feed";
import { FeedFooter } from "./FeedFooter";
import {
  loadIssues,
  matchingIssues,
  periodicalBook,
  subscribedBooks,
  type Periodical,
} from "../sources/periodicals";
import { cleanFilters, select } from "./fields";
import { loadBooks, localBooks as savedBooks } from "./localLibrary";
import { GRID, TitleCard, TitleGrid } from "./TitleCard";
import type { Keys } from "../settings/services";
import { browseTitles, searchModes, titleFields, type TitleSelection } from "./titleCatalogs";
import { Toolbar } from "./Toolbar";

const LocalBooks = lazy(() => import("./LocalBooks"));
const AuthorFeed = lazy(() => import("./AuthorFeed"));
const PeopleFeed = lazy(() => import("./PeopleFeed"));
const FilterDialog = lazy(() => import("./FilterDialog"));

/** The alternate catalogs each space offers in its heading, by its `catalog` address value. */
const OTHER_CATALOGS: Record<TitleSpace, { value: string; label: string }[]> = {
  movies: [{ value: "anime", label: "Anime" }],
  series: [{ value: "anime", label: "Anime" }],
  books: [
    { value: "audiobooks", label: "Audiobooks" },
    { value: "comics", label: "Comics" },
    { value: "manga", label: "Manga" },
    { value: "periodicals", label: "Periodicals" },
  ],
};

export default function TitleSpace(props: RouteSectionProps) {
  const app = useContext(AppContext);
  const params = useParams();
  const location = useLocation();
  const [search, setSearch] = useSearchParams();
  const titleOpen = useMatch(() => "/:space/:id");
  const [localBooks, setLocalBooks] = createSignal(false);
  const [storageError, setStorageError] = createSignal(false);
  const space = (): TitleSpace => (isTitleSpace(params.space) ? params.space : "movies");
  createEffect(space, (current) => {
    if (current === "books") {
      void loadBooks().then(
        () => setStorageError(false),
        () => setStorageError(true),
      );
    }
  });
  const [filtering, setFiltering] = createSignal(false);
  let scroller!: HTMLDivElement;

  const favorites = () => param(search, "view") === "favorites";
  const other = () => OTHER_CATALOGS[space()].find((c) => c.value === param(search, "catalog"));
  const searchingBooks = () => space() === "books" && !favorites();
  const destinations = createMemo(() =>
    searchingBooks()
      ? bookSearchProviders(
          app.settings.providers(),
          other()?.value === "manga" ? "manga" : (archiveShelf(other()?.value) ?? "books"),
        )
      : [],
  );
  const base = createMemo(
    () => ({
      space: space(),
      anime: isFilmSpace(space()) && param(search, "catalog") === "anime",
      shelf: archiveShelf(other()?.value),
      manga: other()?.value === "manga",
      query: param(search, "q"),
    }),
    { equals: sameJson },
  );
  const modes = createMemo(() => (favorites() ? [] : searchModes(base(), app.settings.keys())));
  const mode = () => modes().find(([key]) => key === param(search, "by")) ?? modes()[0];
  const fields = createMemo(() => {
    const result = titleFields(base(), app.settings.keys(), app.settings.settings().region);
    if (base().shelf === "periodicals") {
      const series = app.settings.providerList()?.periodicals ?? [];
      result.unshift(
        select(
          "periodicalSource",
          "Catalog",
          [
            { value: "archive", label: "Internet Archive" },
            { value: "openlibrary", label: "Open Library" },
            ...(series.length ? [{ value: "subscription", label: "Subscription" }] : []),
            ...[...new Set(series.map((row) => row.source))].map((source) => ({
              value: "provider-" + source,
              label: source,
            })),
            ...series.map((row) => ({
              value: "series-" + row.id,
              label: row.name,
              group: row.source,
            })),
          ],
          "Default",
        ),
      );
    }
    return result;
  });
  const filters = createMemo(
    () =>
      cleanFilters(
        {
          ...asFilters(search),
          ...(param(search, "catalog") === "archive" ? { archive: "1" } : {}),
        },
        fields(),
      ),
    {
      equals: sameJson,
    },
  );
  const combinedSearch = () => destinations().length > 0;
  const byCountry = () => fields().some((field) => field.key === "country");
  const dialogFields = () => fields().filter((field) => field.key !== "country");
  // A new request starts a new list: a new search, filter, catalog, key or region.
  const request = createMemo<TitleRequest>(
    () => ({
      selection: {
        ...base(),
        searchBy: base().query ? mode()?.[0] : undefined,
        filters: filters(),
      },
      keys: app.settings.keys(),
      region: app.settings.settings().region,
    }),
    { equals: sameJson },
  );
  const links = createMemo(() => listSearch(location.search));

  createEffect(
    () => [space(), rememberedSearch(location.search), !!titleOpen()] as const,
    ([current, remembered, open]) => {
      if (!open) app.remember(current, remembered);
    },
  );
  // Braces: scrollTo returns a promise in some browsers, which an effect may not return.
  createEffect(request, () => {
    scroller?.scrollTo({ top: 0 });
  });

  const noun = () =>
    base().shelf ??
    (base().manga ? "manga" : base().anime ? "anime" : SPACE_LABEL[space()].toLowerCase());

  return (
    <div class="absolute inset-0 flex flex-col">
      <div class="flex min-h-0 flex-1 flex-col" inert={!!titleOpen()}>
        <Toolbar
          scroller={() => scroller}
          heading={
            <Show when={!favorites()} fallback="Favorites">
              <CatalogPicker
                label={SPACE_LABEL[space()]}
                options={OTHER_CATALOGS[space()]}
                value={other()?.value}
                onChange={(catalog) => setSearch({ catalog, by: undefined, archive: undefined })}
              />
            </Show>
          }
          searchLabel={
            "Search " +
            (favorites() ? "favorites" : mode()?.[0] ? mode()![1].toLowerCase() : noun())
          }
          query={base().query}
          searchTools={
            modes().length || destinations().length
              ? (draft) => (
                  <>
                    <Show when={modes().length > 0 && !combinedSearch()}>
                      <select
                        aria-label="Search by"
                        class="h-11 min-w-0 max-w-[29vw] max-[30rem]:field-sizing-content rounded-control bg-transparent px-1 hover:bg-white/5 [&_option]:bg-panel"
                        onChange={(e) => setSearch({ by: e.currentTarget.value || undefined })}
                      >
                        <For each={modes()}>
                          {([key, label]) => (
                            <option value={key} selected={key === mode()?.[0]}>
                              {label}
                            </option>
                          )}
                        </For>
                      </select>
                    </Show>
                    <Show when={destinations().length > 0}>
                      <Menu
                        title={
                          combinedSearch()
                            ? "Search by or open another site"
                            : "Search another site in a new tab"
                        }
                        disabled={!combinedSearch() && !draft().trim()}
                        class="flex h-11 items-center gap-1 rounded-control px-1 hover:bg-white/5 disabled:opacity-50"
                        label={
                          <>
                            {combinedSearch() ? mode()?.[1] : "Search on…"}
                            <ChevronDown size={16} />
                          </>
                        }
                      >
                        <Show when={combinedSearch()}>
                          <p class="px-3 py-1 text-sm text-muted">Search by</p>
                          <For each={modes()}>
                            {([key, label]) => (
                              <button
                                type="button"
                                role="menuitemradio"
                                aria-checked={key === mode()?.[0] ? "true" : "false"}
                                class="flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 hover:bg-white/5"
                                onClick={() => setSearch({ by: key || undefined })}
                              >
                                {label}
                                <Show when={key === mode()?.[0]}>
                                  <Check size={18} class="text-accent" />
                                </Show>
                              </button>
                            )}
                          </For>
                          <hr class="my-1 border-line" />
                          <p class="px-3 py-1 text-sm text-muted">
                            {draft().trim()
                              ? "Search text only in a new tab"
                              : "Enter text to search other sites"}
                          </p>
                        </Show>
                        {/* A direct link tap works on iOS even when a select change cannot open a popup. */}
                        <For each={destinations()}>
                          {(provider) => (
                            <Show
                              when={bookSearchUrl(provider, draft())}
                              fallback={<MenuItem disabled>{provider.name}</MenuItem>}
                            >
                              {(url) => <MenuItem href={url()}>{provider.name}</MenuItem>}
                            </Show>
                          )}
                        </For>
                      </Menu>
                    </Show>
                  </>
                )
              : undefined
          }
          onCloseSearch={() => setSearch({ q: undefined, by: undefined }, { replace: true })}
          onQuery={(q) => setSearch({ q: q || undefined }, { replace: true })}
          favorites={favorites()}
          onFavorites={() =>
            setSearch({ view: favorites() ? undefined : "favorites", q: undefined, by: undefined })
          }
          tools={
            <>
              <Show when={space() === "books"}>
                <button
                  class="icon-btn"
                  title="Add book"
                  aria-label="Add book"
                  onClick={() => setLocalBooks(true)}
                >
                  <Plus size={22} />
                </button>
              </Show>
              <Show when={!favorites() && byCountry()}>
                <CountryPicker
                  value={filters().country ?? ""}
                  all="All countries"
                  label="Country of origin"
                  onChange={(country) => setSearch({ country: country || undefined })}
                />
              </Show>
            </>
          }
          filtersActive={Object.keys(filters()).some((key) => key !== "country")}
          onFilters={favorites() ? undefined : () => setFiltering(true)}
        />
        <div
          ref={scroller}
          class="scrollbar-thin min-h-0 flex-1 overflow-auto max-md:scroll-pt-(--toolbar-height) max-md:pt-(--toolbar-height)"
        >
          <div class="mx-auto w-[min(1440px,100%-96px)] pb-[calc(var(--spacing-bar)+var(--spacing-video)+60px)] max-md:w-[calc(100%-36px)]">
            <Show when={space() === "books" && storageError()}>
              <p role="alert">Could not load books saved in this browser.</p>
            </Show>
            <Show
              when={favorites()}
              fallback={
                <Show when={request()} keyed>
                  {(current) => <TitleFeed request={current} search={links()} noun={noun()} />}
                </Show>
              }
            >
              <FavoriteTitles space={space()} query={base().query} search={links()} />
            </Show>
          </div>
        </div>
      </div>
      <Show when={space() === "books" && localBooks()}>
        <LocalBooks search={links()} onClose={() => setLocalBooks(false)} />
      </Show>
      <Show when={filtering()}>
        <FilterDialog
          fields={dialogFields()}
          values={filters()}
          onApply={(values) => {
            const cleared = Object.fromEntries(
              dialogFields().map((field) => [field.key, undefined]),
            );
            setSearch({
              ...cleared,
              ...values,
              ...(param(search, "catalog") === "archive" ? { catalog: undefined } : {}),
            });
          }}
          onClose={() => setFiltering(false)}
        />
      </Show>
      {props.children}
    </div>
  );
}

interface TitleRequest {
  selection: TitleSelection;
  keys: Keys;
  region: string;
}

/** One list for one request; a new request mounts a new feed and cancels this one. */
function TitleFeed(props: { request: TitleRequest; search: string; noun: string }) {
  const { selection, keys, region } = props.request;
  const { notify, settings } = useContext(AppContext);
  if (selection.searchBy === "author")
    return <AuthorFeed selection={selection} search={props.search} />;
  if (selection.searchBy === "staff" || selection.searchBy === "characters")
    return (
      <PeopleFeed
        query={selection.query}
        anilist={selection.searchBy}
        manga={selection.manga}
        search={props.search}
      />
    );
  if (selection.searchBy === "people")
    return <PeopleFeed query={selection.query} token={keys.tmdb} search={props.search} />;
  if (
    selection.shelf === "periodicals" &&
    selection.filters.periodicalSource?.startsWith("series-")
  ) {
    const list = settings.providerList();
    const series = list?.periodicals?.find(
      (row) => "series-" + row.id === selection.filters.periodicalSource,
    );
    if (list && series)
      return (
        <IssueGrid series={series} feedUrl={list.url} selection={selection} search={props.search} />
      );
  }
  const feed = createFeed(
    (cursor, signal) => browseTitles(selection, Number(cursor ?? 1), keys, region, signal, notify),
    { key: itemKey },
  );
  const includeLocal =
    selection.space === "books" &&
    !selection.shelf &&
    !selection.manga &&
    (!selection.searchBy || selection.searchBy === "title") &&
    !Object.keys(selection.filters).length;
  const items = createMemo(() => {
    if (selection.shelf === "periodicals") {
      const series = settings.providerList()?.periodicals ?? [];
      return [
        ...subscribedBooks(series, selection.query, selection.searchBy, selection.filters),
        ...feed.items(),
      ];
    }
    if (!includeLocal) return feed.items();
    const term = selection.query.trim().toLowerCase();
    const local = savedBooks().filter((book) => {
      const fields =
        selection.searchBy === "title" ? [book.name] : [book.name, book.author, book.filename];
      return fields.some((field) => field?.toLowerCase().includes(term));
    });
    return [...local, ...feed.items()];
  });
  return (
    <>
      <TitleGrid items={items()} search={props.search} />
      <FeedFooter
        feed={feed}
        loading={"Loading " + props.noun + "…"}
        empty={items().length ? "" : "No matches. Try another search or fewer filters."}
      />
    </>
  );
}

function FavoriteTitles(props: { space: TitleSpace; query: string; search: string }) {
  const app = useContext(AppContext);
  const items = createMemo(() => {
    const term = props.query.toLowerCase();
    return app.favorites
      .all()
      .flatMap((item) =>
        (item.kind === "title" || item.kind === "book") &&
        item.space === props.space &&
        item.name.toLowerCase().includes(term)
          ? [item]
          : [],
      );
  });
  return (
    <>
      <TitleGrid items={items()} search={props.search} />
      <Show when={!items().length}>
        <p class="py-10 text-center text-muted">
          {props.query ? "No favorites match this search." : "Favorites you star appear here."}
        </p>
      </Show>
    </>
  );
}

function IssueGrid(props: {
  series: Periodical;
  feedUrl: string;
  selection: TitleSelection;
  search: string;
}) {
  const { series, selection } = props;
  const feed = createFeed(
    async (_, signal) => {
      const issues = await loadIssues(series, props.feedUrl, signal);
      return {
        items: matchingIssues(
          series,
          issues,
          selection.query,
          selection.searchBy,
          selection.filters,
        ),
      };
    },
    { key: (row) => String(row.index) },
  );
  function search(index: number) {
    const params = new URLSearchParams(props.search);
    params.set("issue", String(index + 1));
    return "?" + params;
  }
  return (
    <>
      <div class={GRID}>
        <For each={feed.items()}>
          {(row) => (
            <TitleCard
              item={{
                ...periodicalBook(series),
                name: row.issue.name,
                art: row.issue.art ?? series.art,
              }}
              subtitle={series.name}
              search={search(row.index)}
            />
          )}
        </For>
      </div>
      <FeedFooter feed={feed} loading="Loading issues…" empty="No matching issues." />
    </>
  );
}
