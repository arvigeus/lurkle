import { createSignal, For, Show } from "solid-js";
import { createFetch } from "../lib/fetching";
import { bookAuthor, browseBooks, searchAuthors, type AuthorResult } from "../sources/openlibrary";
import { AuthorBio } from "../title/AuthorBio";
import { Art } from "../ui/Art";
import { Dialog } from "../ui/Dialog";
import { Section } from "../ui/Status";
import { createFeed } from "./feed";
import { FeedFooter } from "./FeedFooter";
import { TitleGrid } from "./TitleCard";
import type { TitleSelection } from "./titleCatalogs";

type Props = { selection: TitleSelection; search: string };

export default function AuthorFeed(props: Props) {
  const [selected, setSelected] = createSignal<AuthorResult>();
  const feed = createFeed(
    (cursor, signal) => searchAuthors(props.selection.query, Number(cursor ?? 1), signal),
    { key: (a) => a.key },
  );
  return (
    <>
      <ul class="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-x-4 gap-y-5">
        <For each={feed.items()}>
          {(a) => (
            <li class="min-w-0">
              <button
                type="button"
                class="block w-full text-left hover:text-accent"
                onClick={() => setSelected(a)}
              >
                <Art
                  src={"https://covers.openlibrary.org/a/olid/" + a.key + "-M.jpg?default=false"}
                  name={a.name}
                  class="aspect-[2/3] w-full"
                />
                <span class="mt-2 block truncate font-semibold">{a.name}</span>
                <small class="line-clamp-2 text-muted">{a.top_work ?? a.birth_date}</small>
              </button>
            </li>
          )}
        </For>
      </ul>
      <FeedFooter feed={feed} loading="Loading authors…" empty="No authors found." />
      <Show when={selected()} keyed>
        {(author) => (
          <Dialog title="Author" class="w-[min(980px,100vw-24px)]" onClose={() => setSelected()}>
            <AuthorProfile author={author} selection={props.selection} search={props.search} />
          </Dialog>
        )}
      </Show>
    </>
  );
}

function AuthorProfile(props: Props & { author: AuthorResult }) {
  const { key } = props.author;
  const { filters } = props.selection;
  const archive = filters.archive === "1";
  const author = createFetch((signal) => bookAuthor(key, signal));
  const works = createFeed(
    (cursor, signal) =>
      browseBooks("author_key:" + key, Number(cursor ?? 1), filters, archive, signal),
    { key: (b) => b.id },
  );
  return (
    <div class="pt-4">
      <Section loading="Loading author…">
        <AuthorBio author={author()} />
      </Section>
      <h3 class="mt-8 mb-4 text-xl font-semibold">{archive ? "Public scans" : "Works"}</h3>
      <div
        onClick={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("a") &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.shiftKey
          )
            event.currentTarget.closest("dialog")?.close();
        }}
      >
        <TitleGrid items={works.items()} search={props.search} />
      </div>
      <FeedFooter feed={works} loading="Loading works…" empty="No works match this selection." />
    </div>
  );
}
