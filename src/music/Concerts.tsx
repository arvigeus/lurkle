import { useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Show, useContext, onSettled } from "solid-js";
import Plus from "@lucide/solid/icons/plus";
import Pencil from "@lucide/solid/icons/pencil";
import ChevronDown from "@lucide/solid/icons/chevron-down";
import ExternalLink from "@lucide/solid/icons/external-link";
import Play from "@lucide/solid/icons/play";
import { AppContext } from "../app/context";
import { Toolbar } from "../browse/Toolbar";
import { param } from "../browse/address";
import { createFeed } from "../browse/feed";
import { FeedFooter } from "../browse/FeedFooter";
import { itemKey, type Concert } from "../media";
import { joinInfo } from "../lib/text";
import { openExternal, siteName } from "../lib/url";
import { concerts, type ConcertSearch } from "../sources/concerts";
import { describeError } from "../lib/http";
import { Art } from "../ui/Art";
import { FavoriteButton } from "../ui/FavoriteButton";
import { MusicHeading } from "./MusicHeading";
import { itemClass, rowClass } from "./TrackRow";
import { ConcertEditor } from "./ConcertEditor";
import { archiveConcertTracks, concertQueue, setlist } from "./concert";

export default function Concerts() {
  const app = useContext(AppContext);
  const [search, setSearch] = useSearchParams();
  const favorites = () => param(search, "view") === "favorites";
  const query = () => param(search, "q");
  const by = (): ConcertSearch | undefined => {
    const value = param(search, "by");
    return value === "artist" || value === "concert" || value === "song" ? value : undefined;
  };
  const request = createMemo(() => ({ query: query(), by: by() }));
  const [editor, setEditor] = createSignal<{ show?: Concert }>();
  const close = () => setEditor(undefined);
  let scroller!: HTMLDivElement;
  onSettled(() => {
    app.remember("music", "?catalog=concerts");
  });
  createEffect(
    () => [favorites(), query(), by()],
    () => {
      scroller?.scrollTo({ top: 0 });
    },
  );
  function matches(show: Concert) {
    const fields =
      by() === "song"
        ? show.parts.map((part) => part.name)
        : by() === "concert"
          ? [show.name]
          : [show.artist || show.name];
    return fields.join(" ").toLowerCase().includes(query().toLowerCase());
  }
  const saved = () =>
    app.favorites
      .all()
      .filter(
        (x): x is Concert =>
          x.kind === "concert" && (favorites() || x.id.startsWith("local-")) && matches(x),
      );
  return (
    <div class="absolute inset-0 flex flex-col">
      <Toolbar
        scroller={() => scroller}
        heading={favorites() ? "Favorites" : <MusicHeading />}
        searchLabel="Search concerts"
        searchTools={() => (
          <select
            aria-label="Search concerts by"
            class="h-11 max-w-[29vw] rounded-control bg-transparent px-1 hover:bg-white/5 [&_option]:bg-panel"
            onChange={(event) => setSearch({ by: event.currentTarget.value || undefined })}
          >
            <For each={["artist", "concert", "song"] as const}>
              {(value) => (
                <option value={value} selected={(by() ?? "artist") === value}>
                  {value[0].toUpperCase() + value.slice(1)}
                </option>
              )}
            </For>
          </select>
        )}
        onCloseSearch={() => setSearch({ by: undefined }, { replace: true })}
        query={query()}
        onQuery={(q) => setSearch({ q: q || undefined }, { replace: true })}
        favorites={favorites()}
        onFavorites={() => setSearch({ view: favorites() ? undefined : "favorites", q: undefined })}
        tools={
          <button
            type="button"
            class="icon-btn"
            aria-label="Add concert"
            title="Add concert"
            onClick={() => setEditor({})}
          >
            <Plus size={21} />
          </button>
        }
      />
      <div
        ref={scroller}
        class="scrollbar-thin min-h-0 flex-1 overflow-auto max-md:scroll-pt-(--toolbar-height) max-md:pt-(--toolbar-height)"
      >
        <div class="mx-auto w-[min(1440px,100%-96px)] pb-[calc(var(--spacing-bar)+var(--spacing-video)+60px)] max-md:w-[calc(100%-36px)]">
          <Show when={saved().length && !favorites()}>
            <h2 class={heading}>My concerts</h2>
          </Show>
          <ul>
            <For each={saved()}>
              {(show) => (
                <ConcertRow
                  show={show}
                  edit={app.favorites.remote(show) ? undefined : () => setEditor({ show })}
                />
              )}
            </For>
          </ul>
          <Show
            when={!favorites()}
            fallback={
              <Show when={!saved().length}>
                <p class="py-10 text-center text-muted">
                  {query()
                    ? "No matching concerts."
                    : "Add a concert or star a recording to keep it here."}
                </p>
              </Show>
            }
          >
            <Show when={request()} keyed>
              {(request) => <Archive query={request.query} by={request.by ?? "artist"} />}
            </Show>
          </Show>
        </div>
      </div>
      <Show when={editor()} keyed>
        {(state) => (
          <ConcertEditor
            show={state.show}
            close={close}
            saved={() => {
              close();
              setSearch({ q: undefined }, { replace: true });
              scroller.scrollTo({ top: 0 });
            }}
          />
        )}
      </Show>
    </div>
  );
}
const heading = "px-3 pt-5 pb-2 text-sm font-semibold text-muted max-sm:px-0";
function Archive(props: { query: string; by: ConcertSearch }) {
  const feed = createFeed<Concert>(
    (page, signal) => concerts(props.query, Number(page ?? 1), signal, props.by),
    { key: itemKey },
  );
  return (
    <>
      <ul>
        <For each={feed.items()}>{(show) => <ConcertRow show={show} />}</For>
      </ul>
      <FeedFooter feed={feed} loading="Loading concerts…" empty="No matching archive recordings." />
    </>
  );
}
let pendingConcert: AbortController | undefined;
function ConcertRow(props: { show: Concert; edit?: () => void }) {
  const app = useContext(AppContext);
  const show = props.show;
  const parts = setlist(show);
  const first = parts[0];
  const multi = parts.length > 1;
  const [expanded, setExpanded] = createSignal(false);
  const [loading, setLoading] = createSignal(false);
  const archive = show.id.startsWith("archive-");
  const art = archive
    ? "https://archive.org/services/img/" + show.id.slice(8)
    : first.track?.videoId
      ? "https://i.ytimg.com/vi/" + first.track.videoId + "/mqdefault.jpg"
      : undefined;
  function play(i: number) {
    if (loading()) return;
    pendingConcert?.abort();
    if (archive) {
      const controller = new AbortController();
      pendingConcert = controller;
      const previous = app.player.now();
      setLoading(true);
      void archiveConcertTracks(show, controller.signal)
        .then((tracks) => {
          if (!controller.signal.aborted && previous === app.player.now())
            app.player.playTrack(tracks[0], () => tracks);
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted)
            app.notify(describeError(error, "Couldn’t load this concert. Try the Archive link."));
        })
        .finally(() => setLoading(false));
      return;
    }
    const { track, link, name } = parts[i];
    if (track) app.player.playTrack(track, () => concertQueue(parts, i));
    else if (link.kind === "embed") app.player.openEmbed(name, link.url);
    else if (link.kind === "external") openExternal(link.url);
  }
  const external = (url: string) => (
    <a
      class="icon-btn"
      aria-label="Open original link"
      title={siteName(url)}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      <ExternalLink size={16} />
    </a>
  );
  return (
    <li>
      <div class={itemClass}>
        <button
          type="button"
          class={rowClass}
          aria-current={
            !multi && first.track && app.player.currentKey() === itemKey(first.track)
              ? "true"
              : undefined
          }
          aria-expanded={multi ? (expanded() ? "true" : "false") : undefined}
          disabled={loading()}
          onClick={() => (multi ? setExpanded(!expanded()) : play(0))}
        >
          <Art src={art} name={show.name} class="size-[54px] rounded-md max-sm:size-11" />
          <span class="min-w-0 flex-1">
            <span class="block truncate font-semibold" title={show.name}>
              {archive ? show.name.replace(/ Live at .+ on \d{4}-\d{2}-\d{2}$/i, "") : show.name}
            </span>
            <small class="block truncate text-muted">
              {joinInfo(
                show.artist,
                multi ? parts.length + " parts" : !archive ? siteName(first.url) : undefined,
              )}
            </small>
          </span>
          {multi ? (
            <ChevronDown size={18} class={expanded() ? "rotate-180" : ""} />
          ) : !archive && first.link.kind === "external" ? (
            <ExternalLink size={17} />
          ) : (
            <Play size={17} />
          )}
        </button>
        <Show when={!multi && first.link.kind !== "external"}>{external(first.url)}</Show>
        <Show when={props.edit} fallback={<FavoriteButton item={show} size={17} />}>
          {(edit) => (
            <button
              type="button"
              class="icon-btn"
              aria-label="Edit concert"
              onClick={() => edit()()}
            >
              <Pencil size={17} />
            </button>
          )}
        </Show>
      </div>
      <Show when={expanded()}>
        <ol class="ml-6 border-l border-edge pl-4">
          <For each={parts}>
            {(part, index) => (
              <li class={itemClass}>
                <button
                  class={rowClass}
                  type="button"
                  aria-current={
                    part.track && app.player.currentKey() === itemKey(part.track)
                      ? "true"
                      : undefined
                  }
                  onClick={() => play(index())}
                >
                  <span class="text-muted tabular-nums">{index() + 1}</span>
                  <span class="min-w-0 flex-1 truncate">{part.name}</span>
                  <small class="truncate text-muted">{siteName(part.url)}</small>
                  {part.link.kind === "external" ? <ExternalLink size={16} /> : <Play size={16} />}
                </button>
                <Show when={part.link.kind !== "external"}>{external(part.url)}</Show>
              </li>
            )}
          </For>
        </ol>
      </Show>
    </li>
  );
}
