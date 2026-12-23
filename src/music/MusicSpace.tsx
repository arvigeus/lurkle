// Music: YouTube Music's chart, searches, genres, and collections that open in place.
import { useLocation, useNavigate, useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, lazy, Show, useContext } from "solid-js";
import ArrowLeft from "@lucide/solid/icons/arrow-left";
import ChevronRight from "@lucide/solid/icons/chevron-right";
import Play from "@lucide/solid/icons/play";
import { AppContext } from "../app/context";
import { param, rememberedSearch, sameJson } from "../browse/address";
import { CountryPicker } from "../browse/CountryPicker";
import { createFeed } from "../browse/feed";
import { FeedFooter } from "../browse/FeedFooter";
import { cleanFilters, fromRecord, select, type Field } from "../browse/fields";
import { Toolbar } from "../browse/Toolbar";
import { describeError } from "../lib/http";
import { regionCode } from "../lib/regions";
import { clock, joinInfo } from "../lib/text";
import { itemKey, type MusicCollection, type MusicCollectionType, type Track } from "../media";
import {
  browseMusic,
  MUSIC_TYPES,
  musicGenres,
  musicPrompt,
  type MusicSelection,
  type MusicType,
} from "../sources/music";
import { Art } from "../ui/Art";
import { FavoriteButton } from "../ui/FavoriteButton";

const FilterDialog = lazy(() => import("../browse/FilterDialog"));

const COLLECTION = /^(artists|albums|playlists):([\w-]{4,80})$/;

/** `?collection=albums:MPREb_…` names an open collection. */
function parseCollection(value: string): { type: MusicCollectionType; id: string } | undefined {
  const match = COLLECTION.exec(value);
  if (!match) return;
  const type = match[1] === "artists" ? "artists" : match[1] === "albums" ? "albums" : "playlists";
  return { type, id: match[2] };
}
const isMusicType = (value: string): value is MusicType => Object.hasOwn(MUSIC_TYPES, value);

export default function MusicSpace() {
  const app = useContext(AppContext);
  const location = useLocation();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const [filtering, setFiltering] = createSignal(false);
  let scroller!: HTMLDivElement;

  const favorites = () => param(search, "view") === "favorites";
  const collection = () => parseCollection(param(search, "collection"));
  // The chart's country, and where songs must be available. The saved region until one is chosen.
  const region = () => regionCode(param(search, "country")) || app.settings.settings().region;
  const fields = (): Field[] => {
    if (collection()) return [];
    return [
      select("genre", "Genre or mood", async (signal) => {
        const rows = await musicGenres(region(), signal);
        // YouTube lists moods first; genres are what people look for here.
        return [...rows]
          .reverse()
          .map((g) => ({ value: g.id, label: g.name + (g.group ? " · " + g.group : "") }));
      }),
    ];
  };
  const filters = createMemo(() => cleanFilters({ genre: param(search, "genre") }, fields()), {
    equals: sameJson,
  });
  const chosenType = () => {
    const type = param(search, "type");
    return isMusicType(type) ? type : "songs";
  };
  const selection = createMemo<MusicSelection>(
    () => {
      const type = chosenType();
      return {
        query: param(search, "q"),
        type:
          param(search, "q") || param(search, "genre") || collection()?.type === "artists"
            ? type
            : "songs",
        // Genre IDs come from YouTube; the filter dialog offers them.
        genre: param(search, "genre"),
        collection: collection(),
      };
    },
    { equals: sameJson },
  );
  const request = createMemo(
    () => ({
      selection: selection(),
      region: region(),
      playlist: app.settings.settings().playlist,
    }),
    { equals: sameJson },
  );

  createEffect(
    () => rememberedSearch(location.search),
    (remembered) =>
      app.remember("music", new URLSearchParams(remembered).has("collection") ? "" : remembered),
  );
  // Braces: scrollTo returns a promise in some browsers, which an effect may not return.
  createEffect(request, () => {
    scroller?.scrollTo({ top: 0 });
  });

  function back() {
    // Opened from a list: going back restores it. Opened from elsewhere: the chart.
    if (location.state) navigate(-1);
    else setSearch({ collection: undefined, name: undefined, q: undefined, type: undefined });
  }

  const typePicker = () => (
    <select
      aria-label="Show"
      class="h-11 min-w-0 max-w-[29vw] rounded-control bg-transparent px-1 hover:bg-white/5 [&_option]:bg-panel"
      onChange={(e) =>
        setSearch({ type: e.currentTarget.value === "songs" ? undefined : e.currentTarget.value })
      }
    >
      <For
        each={fromRecord(MUSIC_TYPES).filter((o) =>
          collection() ? ["songs", "albums"].includes(o.value) : true,
        )}
      >
        {(o) => (
          <option value={o.value} selected={o.value === chosenType()}>
            {o.label}
          </option>
        )}
      </For>
    </select>
  );
  return (
    <div class="absolute inset-0 flex flex-col">
      <Toolbar
        scroller={() => scroller}
        before={
          <Show when={collection() && !favorites()}>
            <button type="button" class="icon-btn -ml-2.5" aria-label="Back" onClick={back}>
              <ArrowLeft size={22} />
            </button>
          </Show>
        }
        heading={
          favorites() ? "Favorites" : collection() ? param(search, "name") || "Collection" : "Music"
        }
        searchLabel={
          collection()
            ? "Filter this list"
            : favorites()
              ? "Search favorites"
              : "Search " + MUSIC_TYPES[chosenType()].toLowerCase()
        }
        query={selection().query}
        onQuery={(q) => setSearch({ q: q || undefined }, { replace: true })}
        favorites={favorites()}
        onFavorites={() => setSearch({ view: favorites() ? undefined : "favorites", q: undefined })}
        tools={
          <Show
            when={
              !favorites() &&
              (collection()?.type === "artists" || (!collection() && selection().genre))
            }
            fallback={
              <Show when={!favorites() && !collection() && !request().playlist}>
                <CountryPicker
                  value={region()}
                  label="Chart country"
                  onChange={(country) => setSearch({ country, genre: undefined })}
                />
              </Show>
            }
          >
            {typePicker()}
          </Show>
        }
        searchTools={() => (
          <Show when={!favorites() && (!collection() || collection()?.type === "artists")}>
            {typePicker()}
          </Show>
        )}
        onCloseSearch={() => {
          if (!collection() && !selection().genre)
            setSearch({ q: undefined, type: undefined }, { replace: true });
        }}
        filtersActive={Object.keys(filters()).length > 0}
        onFilters={favorites() || !fields().length ? undefined : () => setFiltering(true)}
      />
      <div
        ref={scroller}
        class="scrollbar-thin min-h-0 flex-1 overflow-auto max-md:scroll-pt-(--toolbar-height) max-md:pt-(--toolbar-height)"
      >
        <div class="mx-auto w-[min(1440px,100%-96px)] pb-[calc(var(--spacing-bar)+var(--spacing-video)+60px)] max-md:w-[calc(100%-36px)]">
          <Show when={!favorites()} fallback={<FavoriteTracks query={selection().query} />}>
            <Show
              when={musicPrompt(selection())}
              fallback={
                <Show when={request()} keyed>
                  {(current) => <MusicFeed {...current} />}
                </Show>
              }
            >
              {(prompt) => <p class="py-10 text-center text-muted">{prompt()}</p>}
            </Show>
          </Show>
        </div>
      </div>
      <Show when={filtering()}>
        <FilterDialog
          fields={fields()}
          values={filters()}
          onApply={(values) => setSearch({ genre: undefined, ...values })}
          onClose={() => setFiltering(false)}
        />
      </Show>
    </div>
  );
}

function MusicFeed(props: { selection: MusicSelection; region: string; playlist: string }) {
  const { selection, region, playlist } = props;
  const feed = createFeed(
    (cursor, signal) =>
      browseMusic(
        selection,
        typeof cursor === "string" ? cursor : undefined,
        region,
        playlist,
        signal,
      ),
    { key: itemKey },
  );
  const tracks = createMemo(() => feed.items().filter((x): x is Track => x.kind === "track"));
  return (
    <>
      <MusicList items={feed.items()} queue={tracks} />
      <FeedFooter
        feed={feed}
        loading="Loading music…"
        empty={selection.query ? "No matches. Try another search." : "This list is empty."}
      />
    </>
  );
}

function FavoriteTracks(props: { query: string }) {
  const app = useContext(AppContext);
  const tracks = createMemo(() => {
    const term = props.query.toLowerCase();
    return app.favorites
      .all()
      .flatMap((x) =>
        x.kind === "track" && [x.name, x.artist, x.album].join(" ").toLowerCase().includes(term)
          ? [x]
          : [],
      );
  });
  return (
    <>
      <MusicList items={tracks()} queue={tracks} />
      <Show when={!tracks().length}>
        <p class="py-10 text-center text-muted">
          {props.query ? "No favorites match this search." : "Songs you star appear here."}
        </p>
      </Show>
    </>
  );
}

function MusicList(props: {
  items: readonly (Track | MusicCollection)[];
  queue: () => readonly Track[];
}) {
  return (
    <ul class="grid grid-cols-[minmax(0,1fr)] gap-1">
      <For each={props.items} keyed={itemKey}>
        {(item) => <MusicRow item={item()} queue={props.queue} />}
      </For>
    </ul>
  );
}

function MusicRow(props: { item: Track | MusicCollection; queue: () => readonly Track[] }) {
  const track = () => (props.item.kind === "track" ? props.item : undefined);
  const collection = () => (props.item.kind === "collection" ? props.item : undefined);
  return (
    <>
      <Show when={track()}>{(t) => <TrackRow track={t()} queue={props.queue} />}</Show>
      <Show when={collection()}>{(c) => <CollectionRow collection={c()} />}</Show>
    </>
  );
}

// A row is as wide as the list, never its text: the list's one column is minmax(0, 1fr).
const rowClass =
  "group flex min-w-0 flex-1 items-center gap-3.5 px-3 py-2 text-left hover:text-accent aria-[current=true]:text-accent max-sm:gap-2.5 max-sm:px-0 max-sm:py-[7px]";
const itemClass =
  "flex min-w-0 items-center rounded-[10px] pr-1 hover:bg-white/4 has-[[aria-current=true]]:bg-white/4 max-sm:p-0";

function TrackRow(props: { track: Track; queue: () => readonly Track[] }) {
  const app = useContext(AppContext);
  const current = () => app.player.currentKey() === itemKey(props.track);
  return (
    <li class={itemClass}>
      <button
        type="button"
        class={rowClass}
        aria-current={current() ? "true" : undefined}
        aria-label={"Play " + props.track.name}
        onClick={() => {
          try {
            app.player.playTrack(props.track, props.queue);
          } catch (error) {
            app.notify(describeError(error, "Couldn’t play this song."));
          }
        }}
      >
        <Play
          size={17}
          stroke-width={1.6}
          class="shrink-0 group-aria-[current=true]:fill-current max-sm:hidden"
        />
        <Art
          src={props.track.art}
          name={props.track.name}
          class="size-[54px] rounded-md max-sm:size-11"
        />
        <span class="min-w-0 flex-1">
          <span class="block truncate font-semibold">{props.track.name}</span>
          <small class="block truncate text-muted">
            {joinInfo(props.track.artist, props.track.album)}
          </small>
        </span>
        <Show when={props.track.durationMs}>
          {(ms) => (
            <small class="text-muted tabular-nums max-sm:text-xs">{clock(ms() / 1000)}</small>
          )}
        </Show>
      </button>
      <FavoriteButton item={props.track} size={17} />
    </li>
  );
}

function CollectionRow(props: { collection: MusicCollection }) {
  // A new history entry, so Back returns to the list.
  const href = () =>
    "/music?" +
    new URLSearchParams({
      collection: props.collection.type + ":" + props.collection.id,
      name: props.collection.name,
    });
  return (
    <li class={itemClass}>
      <a href={href()} state={JSON.stringify({ from: "list" })} class={rowClass}>
        <Art
          src={props.collection.art}
          name={props.collection.name}
          class={
            props.collection.type === "artists"
              ? "size-[54px] rounded-full max-sm:size-11"
              : "size-[54px] rounded-md max-sm:size-11"
          }
        />
        <span class="min-w-0 flex-1">
          <span class="block truncate font-semibold">{props.collection.name}</span>
          <small class="block truncate text-muted">
            {props.collection.meta || MUSIC_TYPES[props.collection.type]}
          </small>
        </span>
        <ChevronRight size={20} class="text-muted" />
      </a>
    </li>
  );
}
