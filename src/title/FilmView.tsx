import { VideoMenu } from "./VideoMenu";
// A movie or series page below the back button.
import { useLocation } from "@solidjs/router";
import { createSignal, For, Loading, Show, useContext } from "solid-js";
import ExternalLink from "@lucide/solid/icons/external-link";
import { AppContext } from "../app/context";
import { listSearch } from "../browse/address";
import { cardInfo } from "../browse/TitleCard";
import { createFetch } from "../lib/fetching";
import { joinInfo } from "../lib/text";
import { openExternal, secure } from "../lib/url";
import type { Title } from "../media";
import type { TitleDetails } from "../sources/types";
import { ratingIcon, ratingLink, type Rating } from "../sources/ratings";
import { loadDetails, loadRatings } from "./details";
import { FILM_TAB_LABEL, FilmTabContent, filmTabs } from "./FilmTabs";
import { ACTION_ICON, Backdrop, COLUMN, Hero, Logo, Tabs, useTitleAddress } from "./parts";
import { seriesBookmark, type SeriesPosition } from "../storage";
import { sameProvider, type Provider } from "../providers/provider";
import { describeError } from "../lib/http";
import { WatchMenu } from "./WatchMenu";
import { episodeTarget } from "../providers/title";

const RATING_ICONS = import.meta.glob<string>("../assets/ratings/*", {
  eager: true,
  import: "default",
  query: "?url",
});
const iconUrl = (name: string) =>
  Object.entries(RATING_ICONS).find(([path]) => path.includes("/rating_" + name + "."))?.[1];

export default function FilmView(props: { title: Title }) {
  const app = useContext(AppContext);
  const location = useLocation();
  const address = useTitleAddress();
  const [art, setArt] = createSignal<{ title: Title; src?: string }>();
  const details = createFetch(async (signal) => {
    const title = props.title;
    const data = await loadDetails(title, app.settings.keys(), signal, app.notify);
    if (!signal.aborted) setArt({ title, src: secure(data.backdrop) });
    return data;
  });
  const ratings = createFetch((signal) =>
    loadRatings({ title: props.title, details: details(), keys: app.settings.keys() }, signal),
  );
  const [selected, setSelected] = createSignal<Provider>();
  const series = props.title.space === "series";
  const bookmark = series ? seriesBookmark(props.title) : undefined;
  const restored = createFetch(async () => bookmark?.read());
  const [last, setLast] = createSignal<SeriesPosition>();
  const position = () => last() ?? restored();
  const preferred = () => {
    const p = selected();
    return p && app.settings.providers().find((candidate) => sameProvider(candidate, p));
  };
  function selectProvider(p: Provider) {
    setSelected(p);
    address.set({ tab: "episodes" });
  }
  const ids = () => ({
    imdbId: details().imdbId,
    tmdbId: details().tmdbId,
    anilistId: details().anilistId,
  });
  function chooseEpisode(season: number, episode?: number, url?: string) {
    setReveal(0);
    if (episode === undefined) {
      address.set({ season, episode: undefined });
      return;
    }
    const at = { season, episode };
    try {
      const target = url
        ? undefined
        : episodeTarget(props.title, ids(), at, app.settings.providers(), preferred());
      if (target)
        app.player.openProvider(
          props.title.name + " · S" + season + " E" + episode,
          target.provider,
          target.url,
        );
      else {
        const link = url ?? app.links.of(props.title, at)[0]?.url;
        if (!link) return app.notify("Add an episode link or choose a provider in Watch options.");
        openExternal(link);
      }
      address.set(at);
      setLast(at);
      void bookmark?.save(at).catch(() => app.notify("Couldn’t save your episode."));
    } catch (error) {
      app.notify(describeError(error, "Couldn’t play this episode."));
    }
  }
  const [reveal, setReveal] = createSignal(0);
  function showEpisodes() {
    const saved = position();
    address.set({ tab: "episodes", season: saved?.season, episode: saved?.episode });
    setReveal((n) => n + 1);
  }
  const tabs = () => filmTabs(props.title, app.settings.keys());
  const tab = () => tabs().find((t) => t === address.tab()) ?? "overview";
  return (
    <>
      <Hero
        item={props.title}
        backdrop={
          <Backdrop
            film={props.title}
            src={(art()?.title === props.title && art()?.src) || props.title.backdrop}
            poster={props.title.art}
          />
        }
        info={
          <Loading fallback={cardInfo(props.title)}>{filmInfo(props.title, details())}</Loading>
        }
        heading={
          <Loading fallback={props.title.name}>
            <Logo src={details().logo} name={props.title.name} />
          </Loading>
        }
        extra={
          <Loading fallback={<div class="mt-2 h-[34px] max-[540px]:h-[29px]" />}>
            <Ratings
              ratings={ratings()}
              title={props.title}
              imdbId={details().imdbId}
              tmdbId={details().tmdbId}
            />
          </Loading>
        }
        actions={
          <>
            <Loading
              fallback={
                series ? (
                  <button class="btn btn-primary" disabled>
                    Watch
                  </button>
                ) : (
                  <WatchMenu item={props.title} ids={{}} />
                )
              }
            >
              <WatchMenu
                item={props.title}
                ids={ids()}
                watch={series ? showEpisodes : undefined}
                selected={preferred()}
                onSelect={series ? selectProvider : undefined}
              />
              <VideoMenu videos={details().trailers ?? []} />
            </Loading>
            <Show when={secure(props.title.link)}>
              {(link) => (
                <a
                  class={["icon-btn", ACTION_ICON]}
                  href={link()}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open the catalog page"
                  title="Catalog page"
                >
                  <ExternalLink size={18} />
                </a>
              )}
            </Show>
          </>
        }
      />
      <Tabs
        tabs={tabs()}
        labels={FILM_TAB_LABEL}
        current={tab()}
        onChange={(t) => {
          setReveal(0);
          address.set({ tab: t === "overview" ? undefined : t });
        }}
      />
      <div class={COLUMN}>
        <FilmTabContent
          tab={tab()}
          title={props.title}
          details={details}
          search={listSearch(location.search)}
          season={address.season() ?? (series ? position()?.season : undefined)}
          episode={
            address.season()
              ? address.episode()
              : (address.episode() ?? (series ? position()?.episode : undefined))
          }
          reveal={reveal()}
          onEpisode={chooseEpisode}
        />
      </div>
    </>
  );
}

/** Year, length and genres, under the name. */
function filmInfo(title: Title, details: TitleDetails) {
  const runtime = typeof details.runtime === "number" ? details.runtime + " min" : details.runtime;
  return joinInfo(title.year, runtime, (details.genres ?? title.genres)?.join(" / "));
}

const RATING_LABEL: Record<Rating["site"], string> = {
  mal: "MyAnimeList",
  tmdb: "TMDB",
  imdb: "IMDb",
  rt: "Rotten Tomatoes critics",
  rt_audience: "Rotten Tomatoes audience",
  metacritic: "Metacritic",
};

function Ratings(props: { ratings: Rating[]; title: Title; imdbId?: string; tmdbId?: number }) {
  return (
    <ul
      class="mt-2 flex h-[34px] items-center overflow-x-auto [scrollbar-width:none] max-[540px]:h-[29px] gap-x-4 gap-y-1 max-[540px]:gap-x-3"
      aria-label="Scores"
    >
      <For each={props.ratings}>
        {(r) => {
          const link = () =>
            ratingLink(r.site, {
              imdbId: props.imdbId ?? props.title.imdbId,
              tmdbId: props.tmdbId ?? props.title.tmdbId,
              malId: props.title.malId,
              series: props.title.space === "series",
              name: props.title.name,
            });
          const label = RATING_LABEL[r.site];
          return (
            <li class="shrink-0">
              <a
                href={link()}
                target="_blank"
                rel="noopener noreferrer"
                class="flex items-center gap-1.5 py-0.5 text-base font-semibold hover:text-accent max-[540px]:text-sm"
                title={label}
              >
                <img
                  src={iconUrl(ratingIcon(r))}
                  alt={label}
                  class="size-[30px] object-contain max-[540px]:size-[25px]"
                />
                {r.value}
              </a>
            </li>
          );
        }}
      </For>
    </ul>
  );
}
