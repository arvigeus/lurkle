import { VideoMenu } from "./VideoMenu";
// A movie or series page below the back button.
import { useLocation } from "@solidjs/router";
import { createMemo, createSignal, For, Loading, Show, useContext } from "solid-js";
import ExternalLink from "@lucide/solid/icons/external-link";
import { AppContext } from "../app/context";
import { listSearch } from "../browse/address";
import { cardInfo } from "../browse/TitleCard";
import { createFetch } from "../lib/fetching";
import { joinInfo } from "../lib/text";
import { secure } from "../lib/url";
import type { Title } from "../media";
import type { TitleDetails } from "../sources/types";
import { ratingIcon, ratingLink, type Rating } from "../sources/ratings";
import { loadDetails, loadRatings } from "./details";
import { FILM_TAB_LABEL, FilmTabContent, filmTabs } from "./FilmTabs";
import { ACTION_ICON, Backdrop, COLUMN, Hero, Logo, Tabs, useTitleAddress } from "./parts";
import { resolveTemplate, sameProvider, type Provider } from "../providers/provider";
import { describeError } from "../lib/http";
import { WatchMenu } from "./WatchMenu";
import { matchesSpace, providerSpaceOf, templateValues } from "../providers/title";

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
  const selectProvider =
    props.title.space === "series"
      ? (p: Provider) => {
          setSelected(p);
          address.set({ tab: "episodes" });
        }
      : undefined;
  const ids = () => ({
    imdbId: details().imdbId,
    tmdbId: details().tmdbId,
    anilistId: details().anilistId,
  });
  const provider = createMemo(() => {
    if (props.title.space !== "series") return;
    const values = templateValues(props.title, ids(), { season: 1, episode: 1 });
    const available = app.settings
      .providers()
      .filter((p) => matchesSpace(p, providerSpaceOf(props.title)));
    const preferred = selected();
    return (
      (preferred && available.find((p) => sameProvider(p, preferred))) ||
      available.find((p) => {
        try {
          resolveTemplate(p.url, values);
          return true;
        } catch {
          return false;
        }
      })
    );
  });
  function chooseEpisode(season: number, episode?: number) {
    address.set({ season, episode });
    if (episode === undefined) return;
    const p = provider();
    if (!p) return app.notify("Choose a provider in Watch online first.");
    try {
      const url = resolveTemplate(p.url, templateValues(props.title, ids(), { season, episode }));
      app.player.openProvider(props.title.name + " · S" + season + " E" + episode, p, url);
    } catch (error) {
      app.notify(describeError(error, "Couldn’t play this episode."));
    }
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
            <Loading fallback={<WatchMenu item={props.title} ids={{}} onSelect={selectProvider} />}>
              <WatchMenu
                item={props.title}
                ids={ids()}
                selected={provider()}
                onSelect={selectProvider}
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
        onChange={(t) => address.set({ tab: t === "overview" ? undefined : t })}
      />
      <div class={COLUMN}>
        <FilmTabContent
          tab={tab()}
          title={props.title}
          details={details}
          search={listSearch(location.search)}
          season={address.season()}
          episode={address.episode()}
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
