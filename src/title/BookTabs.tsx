// The tabs of a book page.
import { createSignal, For, Match, Show, Switch } from "solid-js";
import { useLocation } from "@solidjs/router";
import { TitleGrid } from "../browse/TitleCard";
import { listSearch } from "../browse/address";
import { createFetch } from "../lib/fetching";
import type { Book } from "../media";
import { authorWorks, bookAuthor, bookEditions, type BookDetails } from "../sources/openlibrary";
import { AuthorBio } from "./AuthorBio";
import { Lightbox } from "../ui/Lightbox";
import { Section } from "../ui/Status";
import { People } from "./Credits";
import { Fact, PROSE } from "./parts";

type ReadingDetails = BookDetails & {
  status?: string;
  chapters?: number;
  volumes?: number;
  score?: number;
};
export type BookTab = "issues" | "volumes" | "chapters" | "overview" | "author" | "editions";
export const BOOK_TAB_LABEL: Record<BookTab, string> = {
  issues: "Issues",
  volumes: "Volumes",
  overview: "Overview",
  chapters: "Chapters",
  author: "Author",
  editions: "Editions",
};
export const bookTabs = (book: Book): BookTab[] =>
  book.id.startsWith("periodicals-")
    ? ["overview", "issues"]
    : book.id.startsWith("comics-")
      ? ["overview", "volumes"]
      : book.id.startsWith("manga-") || book.id.startsWith("audiobooks-")
        ? ["overview", "chapters"]
        : !book.id.startsWith("OL")
          ? ["overview"]
          : book.authorKey
            ? ["overview", "author", "editions"]
            : ["overview", "editions"];

export function BookTabContent(props: { tab: BookTab; book: Book; details: () => ReadingDetails }) {
  return (
    // A boundary per tab: a new tab shows its own loading state instead of holding the last one.
    <Switch>
      <Match when={props.tab === "overview"}>
        <Section>
          <Overview book={props.book} details={props.details} />
        </Section>
      </Match>
      <Match when={props.tab === "author" && props.book.authorKey}>
        {(key) => (
          <Section>
            <Author authorKey={key()} />
          </Section>
        )}
      </Match>
      <Match when={props.tab === "editions"}>
        <Section>
          <Editions book={props.book} />
        </Section>
      </Match>
    </Switch>
  );
}

function Overview(props: { book: Book; details: () => ReadingDetails }) {
  const details = () => props.details();
  const [shown, setShown] = createSignal<number>();
  return (
    <div class="grid gap-4">
      <Show
        when={details().overview}
        fallback={<p class="text-muted">No description available.</p>}
      >
        <p class={PROSE}>{details().overview}</p>
      </Show>
      <dl>
        <Fact label="Author" value={props.book.author} />
        <Fact label="Status" value={details().status} />
        <Fact label="Chapters" value={details().chapters?.toString()} />
        <Fact label="Volumes" value={details().volumes?.toString()} />
        <Fact label="Score" value={details().score ? details().score + " / 10" : undefined} />
        <Fact label="ISBN" value={props.book.isbn} />
      </dl>
      <Show when={details().gallery.length > 1}>
        <div class="flex gap-3 overflow-x-auto overscroll-x-contain pb-2 [scrollbar-color:#ffffff22_transparent] [scrollbar-width:thin]">
          <For each={details().gallery}>
            {(image, index) => (
              <button
                type="button"
                class="shrink-0"
                aria-label={"Open cover " + (index() + 1)}
                onClick={() => setShown(index())}
              >
                <img src={image} alt="" loading="lazy" class="h-40 rounded-card object-cover" />
              </button>
            )}
          </For>
        </div>
      </Show>
      <Show when={shown() !== undefined}>
        <Lightbox images={details().gallery} start={shown() ?? 0} onClose={() => setShown()} />
      </Show>
    </div>
  );
}

function Author(props: { authorKey: string }) {
  const location = useLocation();
  const author = createFetch((signal) => bookAuthor(props.authorKey, signal));
  const works = createFetch((signal) => authorWorks(props.authorKey, signal));
  return (
    <div class="grid gap-8">
      <AuthorBio author={author()} />
      <Section loading="Loading works…">
        <Show when={works().length}>
          <section>
            <h3 class="mb-4 text-xl font-semibold">Works</h3>
            <TitleGrid items={works()} search={listSearch(location.search)} />
          </section>
        </Show>
      </Section>
    </div>
  );
}

function Editions(props: { book: Book }) {
  const editions = createFetch((signal) => bookEditions(props.book.id, signal));
  return (
    <Show when={editions().length} fallback={<p class="text-muted">No editions are listed.</p>}>
      <People people={editions()} search="" />
    </Show>
  );
}
