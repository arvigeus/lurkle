// The tabs of a movie or series page.
import { createSignal, For, lazy, Show } from "solid-js";
import { createSharedRequest } from "../lib/fetching";
import { secure } from "../lib/url";
import type { Title } from "../media";
import type { Person, TitleDetails } from "../sources/types";
import { Flag } from "../ui/Flag";
import { Lightbox } from "../ui/Lightbox";
import { Section, TabPending } from "../ui/Status";
import { Fact, PROSE } from "./parts";

export type FilmTab =
  | "overview"
  | "cast"
  | "episodes"
  | "collections"
  | "services"
  | "subtitles"
  | "spoilers";

export const FILM_TAB_LABEL: Record<FilmTab, string> = {
  overview: "Overview",
  cast: "Cast & crew",
  episodes: "Episodes",
  collections: "Collections",
  services: "Services",
  subtitles: "Subtitles",
  spoilers: "Spoilers",
};

/** Tabs whose data can exist for this title with these keys. */
export function filmTabs(
  title: Title,
  keys: { tmdb?: string; watchmode?: string; opensubtitles?: string },
): FilmTab[] {
  const tabs: FilmTab[] = ["overview"];
  if (title.space === "series") tabs.push("episodes");
  tabs.push("cast", "collections");
  if (title.ref.source !== "anime" && (keys.tmdb || keys.watchmode)) tabs.push("services");
  if (keys.opensubtitles) tabs.push("subtitles");
  tabs.push("spoilers");
  return tabs;
}

export interface FilmTabProps {
  tab: FilmTab;
  title: Title;
  details: () => TitleDetails;
  /** The list's address, which cards here carry on. */
  search: string;
  season?: number;
  episode?: number;
  reveal?: number;
  onEpisode: (season: number, episode?: number, url?: string) => void;
}

// Tabs past the overview load on first use.
const FilmExtraTab = lazy(() => import("./FilmExtras"));

export type FilmExtraProps = FilmTabProps & {
  loadPlot: () => ReturnType<typeof import("../sources/wikipedia").wikipediaPlot>;
};

export function FilmTabContent(props: FilmTabProps) {
  // TitlePage keys this view by title. Switching tabs only replaces the section below.
  const loadPlot = createSharedRequest(async (signal) => {
    const title = {
      name: props.title.name,
      year: props.title.year,
      wikidata: props.details().wikidata,
      anime: props.title.ref.source === "anime",
      series: props.title.space === "series",
    };
    return import("../sources/wikipedia").then((m) => m.wikipediaPlot(title, signal));
  });
  return (
    // A fresh boundary lets the selected tab render immediately while its data loads.
    <Show when={props.tab} keyed>
      {(tab) => (
        <Section fallback={<TabPending label={FILM_TAB_LABEL[tab]} />}>
          {tab === "overview" ? (
            <Overview {...props} />
          ) : (
            <FilmExtraTab {...props} tab={tab} loadPlot={loadPlot} />
          )}
        </Section>
      )}
    </Show>
  );
}

const names = (people: Person[] | undefined) => people?.map((p) => p.name);
/** Lead actors, with their photo where the catalog has one. */
const STARRING = 5;

function Overview(props: FilmTabProps) {
  const [shown, setShown] = createSignal<number>();
  const d = () => props.details();
  const gallery = () => d().gallery ?? [];
  const starring = () =>
    d()
      .cast?.slice(0, STARRING)
      .map((person) => (
        <span class="flex items-center gap-2">
          <Show when={secure(person.art)}>
            {(src) => (
              <img src={src()} alt="" loading="lazy" class="h-9 w-7 rounded object-cover" />
            )}
          </Show>
          {person.name}
        </span>
      ));
  const countries = () =>
    (d().countries ?? props.title.countries)?.map((country) => <Flag country={country} />);
  return (
    <div class="grid gap-4">
      <Show when={d().overview ?? props.title.overview}>
        {(text) => <p class={PROSE}>{text()}</p>}
      </Show>
      <dl>
        <Fact label="Country" value={countries()} />
        <Fact label="Episodes" value={d().episodeCount ?? props.title.episodeCount} />
        <Fact label="Premiere" value={d().premiere} />
        <Fact label="Created by" value={names(d().creators)} />
        <Fact label="Directed by" value={names(d().directors)} />
        <Fact label="Written by" value={names(d().writers)} />
        <Fact label="Starring" value={starring()} />
        <Fact label="Studios" value={d().studios} />
        <Fact label="Source" value={d().sourceMaterial} />
        <Fact label="Age rating" value={d().ageRating} />
      </dl>
      <Show when={d().background}>
        <p class="text-muted whitespace-pre-line">{d().background}</p>
      </Show>
      <Show when={gallery().length}>
        <div class="flex gap-3 overflow-x-auto overscroll-x-contain pb-2 [scrollbar-color:#ffffff22_transparent] [scrollbar-width:thin]">
          <For each={gallery()}>
            {(image, index) => (
              <button
                type="button"
                class="shrink-0"
                aria-label={"Open image " + (index() + 1)}
                onClick={() => setShown(index())}
              >
                <img
                  src={secure(image)}
                  alt=""
                  loading="lazy"
                  class="h-[94px] max-w-[175px] rounded-lg object-cover"
                />
              </button>
            )}
          </For>
        </div>
      </Show>
      <Show when={secure(d().officialSite)}>
        {(link) => (
          <a class="link w-fit text-sm" href={link()} target="_blank" rel="noopener noreferrer">
            Official site
          </a>
        )}
      </Show>
      <Show when={shown() !== undefined}>
        <Lightbox images={gallery()} start={shown() ?? 0} onClose={() => setShown()} />
      </Show>
    </div>
  );
}
