import { useLocation, useNavigate, useSearchParams } from "@solidjs/router";
import { createEffect, For, Show, useContext } from "solid-js";
import ArrowLeft from "@lucide/solid/icons/arrow-left";
import ChevronRight from "@lucide/solid/icons/chevron-right";
import ExternalLink from "@lucide/solid/icons/external-link";
import { AppContext } from "../app/context";
import { param } from "../browse/address";
import { CountryPicker } from "../browse/CountryPicker";
import { Toolbar } from "../browse/Toolbar";
import { createFetch } from "../lib/fetching";
import { regionCode } from "../lib/regions";
import type { Podcast, Episode } from "../media";
import { podcasts } from "../sources/podcasts";
import { Art } from "../ui/Art";
import { FavoriteButton } from "../ui/FavoriteButton";
import { Section } from "../ui/Status";
import { MusicHeading } from "./MusicHeading";
import { itemClass, rowClass, TrackRow } from "./TrackRow";

export default function Podcasts() {
  const app = useContext(AppContext);
  const [search, setSearch] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  let scroller!: HTMLDivElement;
  const country = () => regionCode(param(search, "country")) || app.settings.settings().region;
  const favorites = () => param(search, "view") === "favorites";
  const show = () => (favorites() ? "" : param(search, "show"));
  const query = () => param(search, "q");
  createEffect(
    () => [country(), favorites(), show(), query()],
    () => {
      scroller?.scrollTo({ top: 0 });
    },
  );
  createEffect(
    () => country(),
    (region) => app.remember("music", "?catalog=podcasts&country=" + region),
  );
  function back() {
    if (location.state) navigate(-1);
    else setSearch({ show: undefined, name: undefined, q: undefined });
  }
  return (
    <div class="absolute inset-0 flex flex-col">
      <Toolbar
        scroller={() => scroller}
        before={
          <Show when={show()}>
            <button type="button" class="icon-btn -ml-2.5" aria-label="Back" onClick={back}>
              <ArrowLeft size={22} />
            </button>
          </Show>
        }
        heading={
          favorites() ? (
            "Favorites"
          ) : show() ? (
            param(search, "name") || "Episodes"
          ) : (
            <MusicHeading />
          )
        }
        searchLabel={
          favorites() ? "Search favorites" : show() ? "Filter episodes" : "Search podcasts"
        }
        query={query()}
        onQuery={(q) => setSearch({ q: q || undefined }, { replace: true })}
        favorites={favorites()}
        onFavorites={() => setSearch({ view: favorites() ? undefined : "favorites", q: undefined })}
        tools={
          <Show when={!favorites() && !show()}>
            <CountryPicker
              value={country()}
              label="Podcast country"
              onChange={(country) => setSearch({ country })}
            />
          </Show>
        }
      />
      <div
        ref={scroller}
        class="scrollbar-thin min-h-0 flex-1 overflow-auto max-md:scroll-pt-(--toolbar-height) max-md:pt-(--toolbar-height)"
      >
        <div class="mx-auto w-[min(1440px,100%-96px)] pb-[calc(var(--spacing-bar)+var(--spacing-video)+60px)] max-md:w-[calc(100%-36px)]">
          <Section loading={show() ? "Loading episodes…" : "Loading podcasts…"}>
            <PodcastList country={country()} id={show()} favorites={favorites()} query={query()} />
          </Section>
        </div>
      </div>
    </div>
  );
}

function PodcastList(props: { country: string; id: string; favorites: boolean; query: string }) {
  const app = useContext(AppContext);
  const data = createFetch((signal) =>
    props.favorites
      ? Promise.resolve({ shows: [], episodes: [] })
      : podcasts(props.country, props.id ? "" : props.query, props.id, signal),
  );
  const match = (item: Podcast | Episode) =>
    [item.name, item.artist].join(" ").toLowerCase().includes(props.query.trim().toLowerCase());
  const shows = () =>
    props.favorites
      ? app.favorites.all().filter((x): x is Podcast => x.kind === "podcast" && match(x))
      : props.id
        ? []
        : data().shows;
  const episodes = () =>
    props.favorites
      ? app.favorites.all().filter((x): x is Episode => x.kind === "episode" && match(x))
      : data().episodes.filter(match);
  const href = (show: Podcast) =>
    "/music?" +
    new URLSearchParams({
      catalog: "podcasts",
      show: show.id,
      name: show.name,
      country: props.country,
    });
  return (
    <>
      <Show when={!!props.id && data().shows[0]}>
        {(show) => (
          <div class={itemClass}>
            <div class="min-w-0 flex-1 truncate px-3 py-3 text-muted">{show().artist}</div>
            <Show when={show().link}>
              {(link) => (
                <a
                  href={link()}
                  class="icon-btn"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open in Apple Podcasts"
                  title="Apple Podcasts"
                >
                  <ExternalLink size={17} />
                </a>
              )}
            </Show>
            <FavoriteButton item={show()} size={17} />
          </div>
        )}
      </Show>
      <ul class="grid grid-cols-[minmax(0,1fr)] gap-1">
        <For each={shows()}>
          {(show) => (
            <li class={itemClass}>
              <a class={rowClass} href={href(show)} state={JSON.stringify({ from: "podcasts" })}>
                <Art
                  src={show.art}
                  name={show.name}
                  class="size-[54px] rounded-md max-sm:size-11"
                />
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-semibold">{show.name}</span>
                  <small class="block truncate text-muted">{show.artist}</small>
                </span>
                <ChevronRight size={20} class="text-muted" />
              </a>
              <FavoriteButton item={show} size={17} />
            </li>
          )}
        </For>
        <For each={episodes()}>{(episode) => <TrackRow track={episode} queue={episodes} />}</For>
      </ul>
      <Show when={!shows().length && !episodes().length}>
        <p class="py-10 text-center text-muted">
          {props.query
            ? "No matches. Try another search."
            : props.favorites
              ? "Podcasts and episodes you star appear here."
              : props.id
                ? "No playable audio episodes available."
                : "No podcasts available in this region."}
        </p>
      </Show>
    </>
  );
}
