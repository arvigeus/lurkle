import { createSignal, For, Show, useContext } from "solid-js";
import { AppContext } from "../app/context";
import { createFetch } from "../lib/fetching";
import { secure } from "../lib/url";
import { TitleGrid } from "../browse/TitleCard";
import type { Person } from "../sources/types";
import { Art } from "../ui/Art";
import { Dialog } from "../ui/Dialog";
import { Section } from "../ui/Status";

/** People as portraits with their role. TMDB people open their other work. */
export function People(props: { people: Person[]; search: string }) {
  const [person, setPerson] = createSignal<Person>();
  return (
    <>
      <ul class="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-x-4 gap-y-5">
        <For each={props.people}>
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
                {p.tmdbPerson ? (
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
      <Show when={person()?.tmdbPerson}>
        {(id) => (
          <PersonDialog
            id={id()}
            name={person()?.name ?? ""}
            search={props.search}
            onClose={() => setPerson()}
          />
        )}
      </Show>
    </>
  );
}

function PersonDialog(props: { id: number; name: string; search: string; onClose: () => void }) {
  const app = useContext(AppContext);
  const data = createFetch((signal) => {
    const token = app.settings.keys().tmdb;
    if (!token) return Promise.reject(new Error("A TMDB key is needed for credits."));
    const id = props.id;
    return import("../sources/tmdb").then((m) => m.tmdbPerson(id, token, signal));
  });
  let dialog: HTMLDivElement | undefined;
  return (
    <Dialog title={props.name} onClose={props.onClose} class="w-[min(980px,100vw-24px)]">
      {/* A title opened from here replaces this dialog. */}
      <div
        ref={dialog}
        onClick={(event) =>
          event.target instanceof Element &&
          event.target.closest("a") &&
          dialog?.closest("dialog")?.close()
        }
      >
        <Section loading="Loading credits…">
          <Show when={data().biography}>
            <p class="mb-5 line-clamp-6 whitespace-pre-line text-muted">{data().biography}</p>
          </Show>
          <TitleGrid items={data().credits} search={props.search} />
        </Section>
      </div>
    </Dialog>
  );
}
