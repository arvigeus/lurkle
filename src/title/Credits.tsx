import { createMemo, onSettled, createSignal, For, Show, useContext } from "solid-js";
import { AppContext } from "../app/context";
import { createFetch } from "../lib/fetching";
import type { StaffProfile } from "../sources/staffProfile";
import { Profile } from "./Profile";
import { secure } from "../lib/url";
import { createFeed } from "../browse/feed";
import { FeedFooter } from "../browse/FeedFooter";
import { itemKey, type Book, type Title } from "../media";
import { GRID, TitleCard } from "../browse/TitleCard";
import type { Person } from "../sources/types";
import { Art } from "../ui/Art";
import { Dialog } from "../ui/Dialog";
import { Section } from "../ui/Status";

function More(props: { show: () => void }) {
  let button!: HTMLButtonElement;
  onSettled(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) props.show();
      },
      { rootMargin: "400px" },
    );
    observer.observe(button);
    return () => observer.disconnect();
  });
  return (
    <button ref={button} class="btn mt-4" type="button" onClick={() => props.show()}>
      Load more
    </button>
  );
}

/** People as portraits with their role. TMDB and AniList people open their other work. */
export function People(props: { people: Person[]; search: string }) {
  const [limit, setLimit] = createSignal(48);
  const [person, setPerson] = createSignal<Person>();
  return (
    <>
      <ul class="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-x-4 gap-y-5">
        <For each={props.people.slice(0, limit())}>
          {(p) => {
            const body = (
              <>
                <Art src={p.art} name={p.name} class="aspect-[2/3] w-full" />
                <span class="mt-2 block truncate font-semibold">{p.name}</span>
                <small class="block truncate text-muted">{p.role}</small>
              </>
            );
            const link = secure(p.link);
            return (
              <li class="min-w-0">
                {p.tmdbPerson || p.tvmazePerson || p.anilistStaff || p.anilistCharacter ? (
                  <button
                    type="button"
                    class="block w-full text-left hover:text-accent"
                    onClick={() => setPerson(p)}
                  >
                    {body}
                  </button>
                ) : link ? (
                  <a
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="block hover:text-accent"
                  >
                    {body}
                  </a>
                ) : (
                  body
                )}
              </li>
            );
          }}
        </For>
      </ul>
      <Show keyed when={limit() < props.people.length && limit()}>
        {(n) => <More show={() => setLimit(n + 48)} />}
      </Show>
      <Show when={person()} keyed>
        {(selected) => (
          <PersonDialog person={selected} search={props.search} onClose={() => setPerson()} />
        )}
      </Show>
    </>
  );
}

function PersonDialog(props: { person: Person; search: string; onClose: () => void }) {
  let dialog: HTMLDivElement | undefined;
  return (
    <Dialog
      title={props.person.name}
      leading={
        <Show when={props.person.art}>
          {(src) => (
            <Art
              src={src()}
              name={props.person.name}
              class="my-2 size-14 rounded-full max-sm:size-12"
            />
          )}
        </Show>
      }
      onClose={props.onClose}
      class="w-[min(980px,100vw-24px)]"
    >
      {/* A title opened from here replaces this dialog. */}
      <div
        ref={dialog}
        onClick={(event) =>
          event.target instanceof Element &&
          event.target.closest("a:not([target])") &&
          dialog?.closest("dialog")?.close()
        }
      >
        <Show
          when={props.person.anilistStaff ?? props.person.anilistCharacter}
          fallback={
            <>
              <Show when={props.person.tvmazePerson}>
                {(id) => <TvmazeCredits id={id()} search={props.search} />}
              </Show>
              <Show when={props.person.tmdbPerson}>
                {(id) => <TmdbCredits id={id()} search={props.search} />}
              </Show>
            </>
          }
        >
          {(id) => (
            <AnimeCredits
              id={id()}
              character={!!props.person.anilistCharacter}
              manga={!!props.person.manga}
              search={props.search}
            />
          )}
        </Show>
      </div>
    </Dialog>
  );
}

type CreditsProps = { id: number; search: string };
function TmdbCredits(props: CreditsProps) {
  const app = useContext(AppContext);
  const data = createFetch(async (signal) => {
    const token = app.settings.keys().tmdb;
    if (!token) throw new Error("A TMDB key is needed for credits.");
    const id = props.id;
    return (await import("../sources/tmdb")).tmdbPerson(id, token, signal);
  });
  return (
    <Section loading="Loading credits…">
      <Works biography={data().biography} credits={data().credits} search={props.search} />
    </Section>
  );
}

type Credit = { title: Title | Book; job: string; character?: string };
function AnimeCredits(props: CreditsProps & { character: boolean; manga: boolean }) {
  const [profile, setProfile] = createSignal<StaffProfile>();
  const feed = createFeed<Credit & { date: number }>(
    async (cursor, signal) => {
      const { anilistStaff, anilistAppearances } = await import("../sources/anilist");
      const result =
        props.character || props.manga
          ? await anilistAppearances(
              props.id,
              props.character,
              props.manga,
              Number(cursor ?? 1),
              signal,
            )
          : await anilistStaff(props.id, Number(cursor ?? 1), signal);
      if (!cursor && !signal.aborted) setProfile(result.profile);
      return result;
    },
    { key: (c) => JSON.stringify([itemKey(c.title), c.job, c.character]) },
  );
  const sorted = createMemo(() => [...feed.items()].sort((a, b) => b.date - a.date));
  return (
    <>
      <Show when={profile()}>{(person) => <Profile person={person()} />}</Show>
      <Works credits={sorted()} search={props.search} />
      <FeedFooter
        feed={feed}
        loading="Loading credits…"
        empty={props.manga ? "No manga credits listed." : "No anime credits listed."}
      />
    </>
  );
}
function Works(props: { biography?: string; credits: Credit[]; search: string }) {
  const [job, setJob] = createSignal("");
  const jobs = createMemo(() => [...new Set(props.credits.map((c) => c.job))].sort());
  const works = createMemo(() => props.credits.filter((c) => !job() || c.job === job()));
  return (
    <>
      <Show when={props.biography}>
        <p class="mb-5 line-clamp-6 whitespace-pre-line text-muted">{props.biography}</p>
      </Show>
      <Show when={jobs().length > 1}>
        <select
          class="field mb-4 max-w-64"
          aria-label="Filter by credit type"
          onChange={(e) => setJob(e.currentTarget.value)}
        >
          <option value="">All credits</option>
          <For each={jobs()}>{(role) => <option value={role}>{role}</option>}</For>
        </select>
      </Show>
      <div class={GRID}>
        <For each={works()}>
          {(c) => (
            <TitleCard
              item={c.title}
              search={props.search}
              subtitle={[c.job, c.character].filter(Boolean).join(" · ")}
            />
          )}
        </For>
      </div>
    </>
  );
}

function TvmazeCredits(props: CreditsProps) {
  const data = createFetch(async (signal) =>
    (await import("../sources/tvmaze")).tvmazeCredits(props.id, signal),
  );
  return (
    <Section loading="Loading credits…">
      <Show when={data().length} fallback="No regular cast or crew credits listed.">
        <Works credits={data()} search={props.search} />
      </Show>
    </Section>
  );
}
