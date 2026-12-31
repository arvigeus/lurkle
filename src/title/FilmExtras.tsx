// Film tabs past the overview, loaded when one opens.
import { createEffect, createMemo, For, Loading, Match, Show, Switch, useContext } from "solid-js";
import { AppContext } from "../app/context";
import { createFeed } from "../browse/feed";
import { FeedFooter } from "../browse/FeedFooter";
import { CountryPicker } from "../browse/CountryPicker";
import { TitleGrid } from "../browse/TitleCard";
import { createFetch } from "../lib/fetching";
import { regionName } from "../lib/regions";
import { joinInfo } from "../lib/text";
import { openSubtitles, type Service } from "../sources/services";
import type { Episode, Person } from "../sources/types";
import { Art } from "../ui/Art";
import { Section, TabPending } from "../ui/Status";
import { useTitleAddress } from "./parts";
import { RatingMark } from "./RatingMark";
import { EpisodeMenu } from "./WatchMenu";
import { People } from "./Credits";
import { loadEpisodes, loadServices } from "./details";
import type { FilmExtraProps, FilmTabProps } from "./FilmTabs";

export default function FilmExtraTab(props: FilmExtraProps) {
  return (
    <Switch>
      <Match when={props.tab === "cast"}>
        <Cast {...props} />
      </Match>
      <Match when={props.tab === "episodes"}>
        <Episodes {...props} />
      </Match>
      <Match when={props.tab === "collections"}>
        <More {...props} />
      </Match>
      <Match when={props.tab === "services"}>
        <Services {...props} />
      </Match>
      <Match when={props.tab === "subtitles"}>
        <Subtitles {...props} />
      </Match>
      <Match when={props.tab === "spoilers"}>
        <Spoilers {...props} />
      </Match>
    </Switch>
  );
}

function Cast(props: FilmTabProps) {
  const people = createMemo(() => {
    const d = props.details();
    const named = (people: typeof d.cast, role: string) =>
      (people ?? []).map((p) => ({ ...p, role }));
    const crew = d.crew?.length
      ? d.crew
      : [...named(d.directors, "Director"), ...named(d.writers, "Writer")];
    const leads = new Set(["Director", "Writer", "Screenplay", "Producer", "Executive Producer"]);
    return [
      ...named(d.creators, "Creator"),
      ...crew.filter((p) => leads.has(p.role ?? "")),
      ...(d.cast ?? []),
      ...crew.filter((p) => !leads.has(p.role ?? "")),
    ];
  });
  return (
    <Show
      when={people().length}
      fallback={<p class="text-muted">No cast or crew is listed for this title.</p>}
    >
      <Show
        when={props.details().moreCredits && props.details().anilistId}
        fallback={<People people={people()} search={props.search} />}
      >
        {(id) => <AnimePeople id={id()} first={people()} search={props.search} />}
      </Show>
    </Show>
  );
}

function AnimePeople(props: { id: number; first: Person[]; search: string }) {
  const feed = createFeed<Person>(
    async (cursor, signal) => {
      if (!cursor) return { items: props.first, next: 2 };
      const { moreAnimeCredits } = await import("../sources/anilist");
      return moreAnimeCredits(props.id, Number(cursor), signal);
    },
    { key: (p) => JSON.stringify([p.link, p.name, p.role]) },
  );
  return (
    <>
      <People people={feed.items()} search={props.search} />
      <FeedFooter feed={feed} loading="Loading credits…" empty="No credits listed." />
    </>
  );
}

function Episodes(props: FilmTabProps) {
  const app = useContext(AppContext);
  const address = useTitleAddress();
  const canSearchSubtitles = () =>
    app.settings.keys().opensubtitles && (props.details().imdbId ?? props.title.imdbId);
  const seasons = () => {
    const listed = props.details().seasons?.filter((s) => s.number > 0) ?? [];
    if (props.title.ref.source === "anime") return [{ number: 1, name: "Episodes" }];
    return listed.length ? listed : [{ number: 1, name: "Season 1" }];
  };
  const season = () => props.season ?? seasons()[0]?.number ?? 1;
  const episodes = createFetch((signal) =>
    loadEpisodes(props.title, props.details(), season(), app.settings.keys(), signal),
  );

  return (
    <div class="grid gap-5">
      <div class="flex flex-wrap items-end gap-3 empty:hidden">
        <Show when={seasons().length > 1}>
          <label class="grid gap-1.5 text-sm text-muted">
            Season
            <select
              class="field"
              onChange={(event) => props.onEpisode(Number(event.currentTarget.value))}
            >
              <For each={seasons()}>
                {(s) => (
                  <option value={s.number} selected={s.number === season()}>
                    {s.name}
                  </option>
                )}
              </For>
            </select>
          </label>
        </Show>
      </div>
      <Section fallback={<TabPending label="Episodes" />}>
        <Show
          when={episodes().length}
          fallback={<p class="text-muted">No episode list is available.</p>}
        >
          <ol class="grid gap-2">
            <For each={episodes()}>
              {(e) => (
                <EpisodeRow
                  title={props.title}
                  season={season()}
                  episode={e}
                  chosen={props.episode === e.number}
                  reveal={
                    props.episode === e.number ||
                    (props.episode === undefined && e === episodes()[0])
                      ? props.reveal
                      : undefined
                  }
                  onSubtitles={
                    canSearchSubtitles()
                      ? () => address.set({ tab: "subtitles", season: season(), episode: e.number })
                      : undefined
                  }
                  onChoose={(url) => props.onEpisode(season(), e.number, url)}
                />
              )}
            </For>
          </ol>
        </Show>
      </Section>
    </div>
  );
}

function EpisodeRow(props: {
  title: FilmTabProps["title"];
  season: number;
  episode: Episode;
  chosen: boolean;
  reveal?: number;
  onSubtitles?: () => void;
  onChoose: (url?: string) => void;
}) {
  let row!: HTMLLIElement;
  createEffect(
    () => props.reveal,
    (request) => {
      if (!request) return;
      const frame = requestAnimationFrame(() => row.scrollIntoView({ block: "nearest" }));
      return () => cancelAnimationFrame(frame);
    },
  );
  return (
    <li ref={row} class="flex items-start scroll-mt-16 scroll-mb-24">
      <button
        type="button"
        aria-pressed={props.chosen ? "true" : "false"}
        onClick={() => props.onChoose()}
        class="flex min-w-0 flex-1 items-start gap-4 rounded-xl p-2 text-left hover:bg-white/5 aria-pressed:bg-accent-soft"
      >
        <Art src={props.episode.art} name="" class="aspect-video w-40 max-sm:w-28" />
        <span class="min-w-0 flex-1">
          <span class="block font-semibold">
            {props.episode.number}. {props.episode.name ?? "Episode " + props.episode.number}
          </span>
          <small class="flex flex-wrap items-center gap-x-3 text-muted">
            <Show when={props.episode.date}>{(date) => <span>{date()}</span>}</Show>
            <Show when={props.episode.rating}>
              {(rating) => (
                <span class="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold text-fg">
                  <RatingMark
                    icon={rating().source.toLowerCase()}
                    label={rating().source}
                    class="size-5"
                  />
                  {rating().score.toFixed(1)}
                </span>
              )}
            </Show>
          </small>
          <Show when={props.episode.overview}>
            <span class="mt-1 line-clamp-3 block text-sm text-muted">{props.episode.overview}</span>
          </Show>
        </span>
      </button>
      <EpisodeMenu
        title={props.title}
        at={{ season: props.season, episode: props.episode.number }}
        episode={props.episode}
        onSubtitles={props.onSubtitles}
        onOpen={props.onChoose}
      />
    </li>
  );
}

function More(props: FilmTabProps) {
  const app = useContext(AppContext);
  const collection = createFetch(async (signal) => {
    const id = props.details().collection?.id;
    const token = app.settings.keys().tmdb;
    // Read before the import, so the fetch follows both.
    if (!id || !token) return [];
    return (await import("../sources/tmdb")).tmdbCollection(id, token, signal);
  });
  const groups = () =>
    [
      { name: props.details().collection?.name ?? "", items: collection() },
      { name: "Related", items: props.details().related ?? [] },
      { name: "Recommended", items: props.details().recommended ?? [] },
    ].filter((group) => group.items.length);
  return (
    <Show
      when={groups().length}
      fallback={<p class="text-muted">Nothing related is listed for this title.</p>}
    >
      <div class="grid gap-8">
        <For each={groups()}>
          {(group) => (
            <section>
              <h3 class="mb-4 text-xl font-semibold">{group.name}</h3>
              <TitleGrid items={group.items} search={props.search} />
            </section>
          )}
        </For>
      </div>
    </Show>
  );
}

function Services(props: FilmTabProps) {
  const app = useContext(AppContext);
  const region = () => app.settings.settings().region;
  const services = createFetch((signal) =>
    loadServices(props.title, props.details(), app.settings.keys(), region(), signal),
  );
  return (
    <div class="grid gap-3">
      <p class="flex items-center gap-1 text-sm text-[#b6b7be]">
        Streaming in
        <CountryPicker
          value={region()}
          label="Streaming country"
          onChange={(country) =>
            app.settings.setRegion(country).catch(() => app.notify("Couldn’t save this choice."))
          }
        />
      </p>
      <Loading fallback={<TabPending label="Services" />}>
        <ServiceList services={services()} region={region()} />
      </Loading>
    </div>
  );
}

function ServiceList(props: { services: Service[]; region: string }) {
  return (
    <Show
      when={props.services.length}
      fallback={
        <p class="text-muted">No service in {regionName(props.region)} lists this title.</p>
      }
    >
      <ul class="grid gap-1">
        <For each={props.services}>
          {(service) => (
            <li class="flex items-center justify-between gap-4 rounded-lg px-3 py-2 odd:bg-white/3">
              <Show when={service.url} fallback={<span>{service.name}</span>}>
                {(url) => (
                  <a class="link" href={url()} target="_blank" rel="noopener noreferrer">
                    {service.name}
                  </a>
                )}
              </Show>
              <span class="text-sm text-muted">{joinInfo(service.type, service.price)}</span>
            </li>
          )}
        </For>
      </ul>
    </Show>
  );
}

function Subtitles(props: FilmTabProps) {
  const app = useContext(AppContext);
  const subtitles = createFetch(async (signal) => {
    const key = app.settings.keys().opensubtitles;
    const imdbId = props.details().imdbId ?? props.title.imdbId;
    const series = props.title.space === "series";
    const at = { season: props.season, episode: props.episode };
    if (!key || !imdbId) return [];
    return openSubtitles({ imdbId, series, ...at }, key, signal);
  });
  return (
    <div class="grid gap-3">
      <Show when={props.title.space === "series"}>
        <p class="text-sm text-muted">
          {props.episode
            ? `Season ${props.season ?? 1}, episode ${props.episode}`
            : "All episodes. Choose one in Episodes to narrow the list."}
        </p>
      </Show>
      <Show
        when={subtitles().length}
        fallback={<p class="text-muted">OpenSubtitles has nothing for this title.</p>}
      >
        <ul class="grid max-w-3xl gap-1">
          <For each={subtitles().slice(0, 60)}>
            {(s) => (
              <li class="flex items-center gap-4 rounded-lg px-3 py-2 odd:bg-white/3">
                <span class="w-10 shrink-0 font-mono text-sm uppercase text-muted">
                  {s.language}
                </span>
                <a
                  class="link min-w-0 flex-1 truncate"
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {s.name}
                </a>
                <small class="text-muted">{s.downloads.toLocaleString()}</small>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </div>
  );
}

function Spoilers(props: FilmExtraProps) {
  const plot = createMemo(props.loadPlot);
  return (
    <Show
      when={plot()}
      fallback={<p class="text-muted">Wikipedia has no plot section for this title.</p>}
    >
      {(found) => (
        <article class="grid max-w-[75ch] gap-4">
          <div class="leading-relaxed whitespace-pre-line">{found().text}</div>
          <a class="link text-sm" href={found().link} target="_blank" rel="noopener noreferrer">
            Read on Wikipedia
          </a>
        </article>
      )}
    </Show>
  );
}
