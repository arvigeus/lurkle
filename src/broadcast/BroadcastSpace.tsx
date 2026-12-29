// Radio and Television: stations and channels by country, playing in the bar.
import { useLocation, useParams, useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, lazy, Show, useContext } from "solid-js";
import BoomBox from "@lucide/solid/icons/boom-box";
import Globe from "@lucide/solid/icons/globe";
import Play from "@lucide/solid/icons/play";
import Tv from "@lucide/solid/icons/tv";
import { AppContext } from "../app/context";
import { asFilters, param, rememberedSearch, sameJson } from "../browse/address";
import { CatalogPicker } from "../browse/CatalogPicker";
import { CountryPicker } from "../browse/CountryPicker";
import { createFeed } from "../browse/feed";
import { FeedFooter } from "../browse/FeedFooter";
import { choices, cleanFilters, select, type Field } from "../browse/fields";
import { Toolbar } from "../browse/Toolbar";
import { countryOptions } from "../lib/regions";
import { secure } from "../lib/url";
import { itemKey, type Broadcast } from "../media";
import { SPACE_LABEL, type BroadcastSpace as Space } from "../spaces";
import { browseChannels, CHANNEL_CATEGORIES, channelLanguages } from "../sources/iptv";
import { absorbStation, browseStations, NO_COUNTRY, stationTags } from "../sources/radiobrowser";
import type { Filters } from "../sources/types";
import { Art } from "../ui/Art";
import { FavoriteButton } from "../ui/FavoriteButton";
import { Flag } from "../ui/Flag";

import { createSchedules, Schedules, ScheduleButton } from "./Schedule";
const Ambient = lazy(() => import("./Ambient"));
const FilterDialog = lazy(() => import("../browse/FilterDialog"));

function broadcastFields(space: Space): Field[] {
  const country: Field = select("country", "Country", [
    { value: NO_COUNTRY, label: "No country" },
    ...countryOptions(),
  ]);
  if (space === "radio")
    return [country, { type: "tags", key: "tag", label: "Genre", suggestions: stationTags }];
  return [
    country,
    select("language", "Language", channelLanguages),
    select("category", "Category", choices(CHANNEL_CATEGORIES)),
  ];
}

export default function BroadcastSpace() {
  const app = useContext(AppContext);
  const params = useParams();
  const location = useLocation();
  const [search, setSearch] = useSearchParams();
  const [filtering, setFiltering] = createSignal(false);
  let scroller!: HTMLDivElement;

  const space = (): Space => (params.space === "television" ? "television" : "radio");
  const ambient = () => space() === "radio" && param(search, "catalog") === "ambient";
  const favorites = () => param(search, "view") === "favorites";
  const schedules = createSchedules(
    () => space() === "television",
    () =>
      space() === "television" &&
      favorites() &&
      app.favorites
        .all()
        .some(
          (item) =>
            item.kind === "broadcast" &&
            item.space === "television" &&
            item.streams.some((stream) => !stream.feed),
        ),
  );
  const fields = createMemo(() => broadcastFields(space()));
  const filters = createMemo(() => cleanFilters(asFilters(search), fields()), { equals: sameJson });
  const dialogFields = () => fields().filter((field) => field.key !== "country");
  const request = createMemo(
    () => ({ space: space(), query: param(search, "q"), filters: filters() }),
    {
      equals: sameJson,
    },
  );

  createEffect(
    () => [space(), rememberedSearch(location.search)] as const,
    ([current, remembered]) => app.remember(current, remembered),
  );
  // Braces: scrollTo returns a promise in some browsers, which an effect may not return.
  createEffect(
    () => [request(), ambient(), favorites()],
    () => {
      scroller?.scrollTo({ top: 0 });
    },
  );

  return (
    <div class="absolute inset-0 flex flex-col">
      <Toolbar
        scroller={() => scroller}
        heading={
          favorites() ? (
            "Favorites"
          ) : space() === "radio" ? (
            <CatalogPicker
              label="Radio"
              options={[{ value: "ambient", label: "Ambient" }]}
              value={param(search, "catalog")}
              onChange={(catalog) => setSearch({ catalog, q: undefined })}
            />
          ) : (
            SPACE_LABEL[space()]
          )
        }
        tools={
          <Show when={!favorites() && !ambient()}>
            <CountryPicker
              value={filters().country ?? ""}
              all="All countries"
              extra={[{ value: NO_COUNTRY, label: "No country" }]}
              onChange={(country) => setSearch({ country: country || undefined })}
            />
          </Show>
        }
        searchLabel={
          "Search " +
          (favorites()
            ? "favorites"
            : ambient()
              ? "sounds"
              : space() === "radio"
                ? "stations"
                : "channels")
        }
        query={request().query}
        onQuery={(q) => setSearch({ q: q || undefined }, { replace: true })}
        favorites={favorites()}
        onFavorites={() => setSearch({ view: favorites() ? undefined : "favorites", q: undefined })}
        filtersActive={Object.keys(filters()).some((key) => key !== "country")}
        onFilters={favorites() || ambient() ? undefined : () => setFiltering(true)}
      />
      <div
        ref={scroller}
        class="scrollbar-thin min-h-0 flex-1 overflow-auto max-md:scroll-pt-(--toolbar-height) max-md:pt-(--toolbar-height)"
      >
        <div class="mx-auto w-[min(1440px,100%-96px)] pb-[calc(var(--spacing-bar)+var(--spacing-video)+60px)] max-md:w-[calc(100%-36px)]">
          <Schedules value={schedules}>
            <Show
              when={!ambient()}
              fallback={<Ambient query={request().query} favorites={favorites()} />}
            >
              <Show
                when={!favorites()}
                fallback={<FavoriteBroadcasts space={space()} query={request().query} />}
              >
                <Show when={request()} keyed>
                  {(current) => <BroadcastFeed {...current} />}
                </Show>
              </Show>
            </Show>
          </Schedules>
        </div>
      </div>
      <Show when={filtering()}>
        <FilterDialog
          fields={dialogFields()}
          values={filters()}
          onApply={(values) =>
            setSearch(Object.fromEntries(dialogFields().map((f) => [f.key, values[f.key]])))
          }
          onClose={() => setFiltering(false)}
        />
      </Show>
    </div>
  );
}

function BroadcastFeed(props: { space: Space; query: string; filters: Filters }) {
  const { space, query, filters } = props;
  const feed = createFeed(
    (cursor, signal) =>
      (space === "radio" ? browseStations : browseChannels)(
        query,
        Number(cursor ?? 1),
        filters,
        signal,
      ),
    // Radio Browser lists each stream of a station apart; later pages can add to earlier rows.
    {
      key: (x) => x.id + "|" + (x.streams[0]?.url ?? ""),
      absorb: space === "radio" ? absorbStation : undefined,
    },
  );
  return (
    <>
      <BroadcastList items={feed.items()} />
      <FeedFooter
        feed={feed}
        loading={space === "radio" ? "Loading stations…" : "Loading channels…"}
        empty="No matches. Try another search, country or filter."
      />
    </>
  );
}

function FavoriteBroadcasts(props: { space: Space; query: string }) {
  const app = useContext(AppContext);
  const items = createMemo(() => {
    const term = props.query.toLowerCase();
    return app.favorites
      .all()
      .flatMap((x) =>
        x.kind === "broadcast" &&
        x.space === props.space &&
        (x.name + " " + x.details).toLowerCase().includes(term)
          ? [x]
          : [],
      );
  });
  return (
    <>
      <BroadcastList items={items()} />
      <Show when={!items().length}>
        <p class="py-10 text-center text-muted">
          {props.query
            ? "No favorites match this search."
            : "Stations and channels you star appear here."}
        </p>
      </Show>
    </>
  );
}

function BroadcastList(props: { items: readonly Broadcast[] }) {
  return (
    <ul class="grid grid-cols-[minmax(0,1fr)] gap-0.5">
      <For each={props.items} keyed={itemKey}>
        {(item) => <BroadcastRow item={item()} />}
      </For>
    </ul>
  );
}

// The website column keeps its width on rows without one, so the stream pickers line up.
function BroadcastRow(props: { item: Broadcast }) {
  const app = useContext(AppContext);
  const [chosen, setChosen] = createSignal(0);
  const current = () => app.player.currentKey() === itemKey(props.item);
  const stream = () => props.item.streams[chosen()] ?? props.item.streams[0];
  return (
    <li
      class={[
        props.item.space === "television"
          ? "md:grid-cols-[minmax(0,1fr)_clamp(225px,22vw,285px)_132px]"
          : "md:grid-cols-[minmax(0,1fr)_clamp(225px,22vw,285px)_88px]",
        "grid items-center gap-2 rounded-lg border border-transparent hover:border-accent hover:bg-white/2 has-focus-visible:border-accent max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-1 max-md:gap-y-0 max-md:p-1.5",
      ]}
    >
      <button
        type="button"
        class="group flex min-w-0 items-center gap-3.5 px-3.5 py-[11px] text-left aria-[current=true]:text-accent max-md:col-span-full max-md:gap-2.5 max-md:px-0 max-md:py-1"
        aria-current={current() ? "true" : undefined}
        aria-label={"Play " + props.item.name}
        onClick={() => {
          const s = stream();
          if (s) app.player.playBroadcast(props.item, s);
        }}
      >
        <Play
          size={16}
          stroke-width={1.6}
          class="shrink-0 group-aria-[current=true]:fill-current"
        />
        <Art
          src={props.item.art}
          name={props.item.name}
          fallback={
            <Show
              when={props.item.space === "radio"}
              fallback={<Tv size={24} class="text-muted" />}
            >
              <BoomBox size={24} class="text-muted" />
            </Show>
          }
          class="h-[54px] w-16 rounded-[5px] bg-panel max-md:h-11 max-md:w-12 [&_img]:object-contain"
        />
        <span class="min-w-0 flex-1">
          <span class="block truncate text-[17px] font-semibold max-md:text-[15px]">
            {props.item.name}
          </span>
          <small class="flex items-center gap-1.5 text-sm text-muted max-md:text-[13px]">
            <Show when={props.item.country}>{(c) => <Flag country={c()} />}</Show>
            <span class="truncate max-md:whitespace-normal">{props.item.details}</span>
          </small>
        </span>
      </button>
      <Show
        when={props.item.streams.length > 1}
        fallback={
          <span class="truncate px-2 text-sm text-muted max-md:text-base">{stream()?.label}</span>
        }
      >
        <select
          aria-label={"Stream of " + props.item.name}
          class="h-11 max-w-full min-w-0 justify-self-start truncate rounded-control bg-transparent pr-2 pl-1 text-sm text-muted [field-sizing:content] hover:bg-white/5 hover:text-fg max-md:text-base [&_option]:bg-panel [&_option]:text-fg"
          onChange={(event) => {
            setChosen(Number(event.currentTarget.value));
            const s = stream();
            if (current() && s) app.player.playBroadcast(props.item, s);
          }}
        >
          <For each={props.item.streams}>
            {(s, index) => (
              <option value={index()} selected={index() === chosen()}>
                {s.label}
              </option>
            )}
          </For>
        </select>
      </Show>
      <span class="flex justify-end">
        <Show when={props.item.space === "television"}>
          <ScheduleButton id={props.item.id} name={props.item.name} stream={stream()} />
        </Show>
        <span class="inline-flex w-11 shrink-0">
          <Show when={secure(props.item.link)}>
            {(link) => (
              <a
                class="icon-btn"
                href={link()}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={"Website of " + props.item.name}
                title="Website"
              >
                <Globe size={17} />
              </a>
            )}
          </Show>
        </span>
        <FavoriteButton item={props.item} size={17} />
      </span>
    </li>
  );
}
