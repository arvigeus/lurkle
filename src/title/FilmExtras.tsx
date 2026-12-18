// Film tabs past the overview, loaded when one opens.
import { For, Loading, Match, Show, Switch, useContext } from "solid-js";
import { AppContext } from "../app/context";
import { CountryPicker } from "../browse/CountryPicker";
import { TitleGrid } from "../browse/TitleCard";
import { createFetch } from "../lib/fetching";
import { regionName } from "../lib/regions";
import { joinInfo } from "../lib/text";
import { openSubtitles, type Service } from "../sources/services";
import type { Episode } from "../sources/types";
import { Art } from "../ui/Art";
import { Section } from "../ui/Status";
import { People } from "./Credits";
import { loadEpisodes, loadServices } from "./details";
import type { FilmTabProps } from "./FilmTabs";

export default function FilmExtraTab(props: FilmTabProps) {
  return (
    <Switch>
      <Match when={props.tab === "cast"}>
        <Cast {...props} />
      </Match>
      <Match when={props.tab === "episodes"}>
        <Episodes {...props} />
      </Match>
      <Match when={props.tab === "more"}>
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
  const people = () => [...(props.details().cast ?? [])];
  return (
    <Show
      when={people().length}
      fallback={<p class="text-muted">No cast is listed for this title.</p>}
    >
      <People people={people()} search={props.search} />
    </Show>
  );
}

function Episodes(props: FilmTabProps) {
  const app = useContext(AppContext);
  const seasons = () => {
    const listed = props.details().seasons?.filter((s) => s.number > 0) ?? [];
    if (props.title.ref.source === "anime") return [{ number: 1, name: "Episodes" }];
    return listed.length ? listed : [{ number: 1, name: "Season 1" }];
  };
  const season = () => props.season ?? seasons()[0]?.number ?? 1;
  const episodes = createFetch((signal) =>
    loadEpisodes(props.title, props.details(), season(), app.settings.keys(), signal),
  );
  let manual!: HTMLInputElement;
  return (
    <div class="grid gap-5">
      <div class="flex flex-wrap items-end gap-3">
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
        <form
          class="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const n = Number(manual.value);
            if (Number.isSafeInteger(n) && n > 0) props.onEpisode(season(), n);
          }}
        >
          <label class="grid gap-1.5 text-sm text-muted">
            Episode number
            <input
              ref={manual}
              class="field w-28"
              type="number"
              min="1"
              value={props.episode ?? ""}
            />
          </label>
          <button type="submit" class="btn">
            Choose
          </button>
        </form>
      </div>
      <Section loading="Loading episodes…">
        <Show
          when={episodes().length}
          fallback={
            <p class="text-muted">No episode list is available. Enter an episode number above.</p>
          }
        >
          <ol class="grid gap-2">
            <For each={episodes()}>
              {(e) => (
                <EpisodeRow
                  episode={e}
                  chosen={props.episode === e.number}
                  onChoose={() => props.onEpisode(season(), e.number)}
                />
              )}
            </For>
          </ol>
        </Show>
      </Section>
    </div>
  );
}

function EpisodeRow(props: { episode: Episode; chosen: boolean; onChoose: () => void }) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={props.chosen ? "true" : "false"}
        onClick={() => props.onChoose()}
        class="flex w-full items-start gap-4 rounded-xl p-2 text-left hover:bg-white/5 aria-pressed:bg-accent-soft"
      >
        <Show when={props.episode.art}>
          <Art src={props.episode.art} name="" class="aspect-video w-40 max-sm:w-28" />
        </Show>
        <span class="min-w-0 flex-1">
          <span class="block font-semibold">
            {props.episode.number}. {props.episode.name ?? "Episode " + props.episode.number}
          </span>
          <small class="block text-muted">{props.episode.date}</small>
          <Show when={props.episode.overview}>
            <span class="mt-1 line-clamp-3 block text-sm text-muted">{props.episode.overview}</span>
          </Show>
        </span>
      </button>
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
      <Loading fallback={<p class="animate-pulse text-muted">Loading services…</p>}>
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

const loadPlot = async (...args: Parameters<typeof import("../sources/wikipedia").wikipediaPlot>) =>
  (await import("../sources/wikipedia")).wikipediaPlot(...args);

function Spoilers(props: FilmTabProps) {
  const plot = createFetch((signal) =>
    loadPlot(
      {
        name: props.title.name,
        year: props.title.year,
        wikidata: props.details().wikidata,
        anime: props.title.ref.source === "anime",
        series: props.title.space === "series",
      },
      signal,
    ),
  );
  return (
    <Show
      when={plot()}
      fallback={<p class="text-muted">Wikipedia has no plot section for this title.</p>}
    >
      {(found) => (
        <article class="grid max-w-[75ch] gap-4">
          <p class="text-sm text-muted">The full plot, from Wikipedia. It reveals the ending.</p>
          <div class="leading-relaxed whitespace-pre-line">{found().text}</div>
          <a class="link text-sm" href={found().link} target="_blank" rel="noopener noreferrer">
            Read on Wikipedia
          </a>
        </article>
      )}
    </Show>
  );
}
