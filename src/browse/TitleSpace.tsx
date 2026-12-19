// Movies, Series and Books: a grid of titles, and the title page above it.
import {
  useLocation,
  useMatch,
  useParams,
  useSearchParams,
  type RouteSectionProps,
} from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, lazy, Show, useContext } from "solid-js";
import ChevronDown from "@lucide/solid/icons/chevron-down";
import { AppContext } from "../app/context";
import { bookSearchProviders, bookSearchUrl } from "../providers/provider";
import { openExternal } from "../lib/url";
import { describeError } from "../lib/http";
import { itemKey } from "../media";
import { isFilmSpace, isTitleSpace, SPACE_LABEL, type TitleSpace } from "../spaces";
import { asFilters, listSearch, param, rememberedSearch, sameJson } from "./address";
import { CountryPicker } from "./CountryPicker";
import { createFeed } from "./feed";
import { FeedFooter } from "./FeedFooter";
import { cleanFilters } from "./fields";
import { TitleGrid } from "./TitleCard";
import type { Keys } from "../settings/services";
import { browseTitles, titleFields, type TitleSelection } from "./titleCatalogs";
import { Toolbar } from "./Toolbar";

const FilterDialog = lazy(() => import("./FilterDialog"));

/** The second catalog each space offers in its heading, by its `catalog` address value. */
const OTHER_CATALOG: Record<TitleSpace, { value: string; label: string }> = {
  movies: { value: "anime", label: "Anime" },
  series: { value: "anime", label: "Anime" },
  books: { value: "archive", label: "Internet Archive" },
};

export default function TitleSpace(props: RouteSectionProps) {
  const app = useContext(AppContext);
  const params = useParams();
  const location = useLocation();
  const [search, setSearch] = useSearchParams();
  const titleOpen = useMatch(() => "/:space/:id");
  const [filtering, setFiltering] = createSignal(false);
  let scroller!: HTMLDivElement;

  // The route only matches title spaces; the fallback keeps the type honest.
  const space = (): TitleSpace => (isTitleSpace(params.space) ? params.space : "movies");
  const favorites = () => param(search, "view") === "favorites";
  const searchingBooks = () => space() === "books" && !favorites();
  const destinations = createMemo(() =>
    searchingBooks() ? bookSearchProviders(app.settings.providers()) : [],
  );
  function openBookSearch(select: HTMLSelectElement, query: string) {
    const provider = destinations()[select.selectedIndex - 1];
    select.selectedIndex = 0;
    if (!provider) return;
    try {
      const url = bookSearchUrl(provider, query);
      if (url) openExternal(url);
    } catch (error) {
      app.notify(describeError(error, "Couldn’t open the book search."));
    }
  }
  const base = createMemo(
    () => ({
      space: space(),
      anime: isFilmSpace(space()) && param(search, "catalog") === "anime",
      archive: space() === "books" && param(search, "catalog") === "archive",
      query: param(search, "q"),
    }),
    { equals: sameJson },
  );
  const fields = createMemo(() =>
    titleFields(base(), app.settings.keys(), app.settings.settings().region),
  );
  const filters = createMemo(() => cleanFilters(asFilters(search), fields()), {
    equals: sameJson,
  });
  // Where the catalog filters by country of origin, the toolbar holds it; the dialog the rest.
  const byCountry = () => fields().some((field) => field.key === "country");
  const dialogFields = () => fields().filter((field) => field.key !== "country");
  // A new request starts a new list: a new search, filter, catalog, key or region.
  const request = createMemo<TitleRequest>(
    () => ({
      selection: { ...base(), filters: filters() },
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

  const other = () => base().anime || base().archive;
  const noun = () => (base().anime ? "anime" : SPACE_LABEL[space()].toLowerCase());

  return (
    <div class="absolute inset-0 flex flex-col">
      <div class="flex min-h-0 flex-1 flex-col" inert={!!titleOpen()}>
        <Toolbar
          heading={
            <Show when={!favorites()} fallback="Favorites">
              {/* The text shows the chosen catalog; the invisible select over it sizes to that
                  text, not to its longest option, so the arrow stays beside the name. */}
              <label class="relative inline-flex items-center gap-1.5 rounded-control has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-accent">
                <span aria-hidden="true">
                  {other() ? OTHER_CATALOG[space()].label : SPACE_LABEL[space()]}
                </span>
                <ChevronDown size={22} class="text-muted" aria-hidden="true" />
                <select
                  aria-label={SPACE_LABEL[space()] + " catalog"}
                  class="absolute inset-0 cursor-pointer appearance-none opacity-0"
                  onChange={(event) =>
                    setSearch({ catalog: event.currentTarget.value || undefined })
                  }
                >
                  <option value="" selected={!other()} class="bg-panel text-base">
                    {SPACE_LABEL[space()]}
                  </option>
                  <option
                    value={OTHER_CATALOG[space()].value}
                    selected={other()}
                    class="bg-panel text-base"
                  >
                    {OTHER_CATALOG[space()].label}
                  </option>
                </select>
              </label>
            </Show>
          }
          searchLabel={"Search " + (favorites() ? "favorites" : noun())}
          query={base().query}
          searchTools={
            destinations().length
              ? (draft) => (
                  <select
                    aria-label="Book search provider"
                    title="Search another site in a new tab"
                    disabled={!draft().trim()}
                    class="h-11 min-w-0 max-w-[min(34vw,240px)] truncate rounded-control bg-transparent px-1 hover:bg-white/5 disabled:opacity-50 [&_option]:bg-panel"
                    onChange={(event) => openBookSearch(event.currentTarget, draft())}
                  >
                    <option value="" disabled selected>
                      Search on…
                    </option>
                    <For each={destinations()}>{(p) => <option>{p.name}</option>}</For>
                  </select>
                )
              : undefined
          }
          onQuery={(q) => setSearch({ q: q || undefined }, { replace: true })}
          favorites={favorites()}
          onFavorites={() =>
            setSearch({ view: favorites() ? undefined : "favorites", q: undefined })
          }
          tools={
            <Show when={!favorites() && byCountry()}>
              <CountryPicker
                value={filters().country ?? ""}
                all="All countries"
                label="Country of origin"
                onChange={(country) => setSearch({ country: country || undefined })}
              />
            </Show>
          }
          filtersActive={Object.keys(filters()).some((key) => key !== "country")}
          onFilters={favorites() ? undefined : () => setFiltering(true)}
        />
        <div ref={scroller} class="scrollbar-thin min-h-0 flex-1 overflow-auto">
          <div class="mx-auto w-[min(1440px,100%-96px)] pb-[calc(var(--spacing-bar)+var(--spacing-video)+60px)] max-md:w-[calc(100%-36px)]">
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
      <Show when={filtering()}>
        <FilterDialog
          fields={dialogFields()}
          values={filters()}
          onApply={(values) => {
            const cleared = Object.fromEntries(
              dialogFields().map((field) => [field.key, undefined]),
            );
            setSearch({ ...cleared, ...values });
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
  const { notify } = useContext(AppContext);
  const feed = createFeed(
    (cursor, signal) => browseTitles(selection, Number(cursor ?? 1), keys, region, signal, notify),
    { key: itemKey },
  );
  return (
    <>
      <TitleGrid items={feed.items()} search={props.search} />
      <FeedFooter
        feed={feed}
        loading={"Loading " + props.noun + "…"}
        empty="No matches. Try another search or fewer filters."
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
