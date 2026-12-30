// A book page below the back button.
import {
  createEffect,
  createSignal,
  lazy,
  createMemo,
  Loading,
  For,
  Show,
  useContext,
} from "solid-js";
import { archiveBookId } from "../lib/bookIds";
import { createFetch } from "../lib/fetching";
import { joinInfo } from "../lib/text";
import { AppContext } from "../app/context";
import { bookPosition } from "../storage";
import { TrackRow } from "../music/TrackRow";
import {
  readingSources,
  loadReading,
  scanLabel,
  type ReadingSource,
  type Volume,
} from "../sources/reading";
import { audiobookChapters } from "../sources/audiobooks";
import { Pending, Problem, Section } from "../ui/Status";
import type { Book, Chapter } from "../media";
import { bookDetails, largeCover, otherEditionIds } from "../sources/openlibrary";
import { BOOK_TAB_LABEL, BookTabContent, bookTabs } from "./BookTabs";
import { Backdrop, COLUMN, Hero, Tabs, useTitleAddress } from "./parts";
import { ReadingRow } from "./ReadingParts";
import { WatchMenu } from "./WatchMenu";

import type { LocalBook } from "../browse/localLibrary";

const Reader = lazy(() => import("./Reader"));
const PeriodicalView = lazy(() => import("./PeriodicalView"));
const LocalBookView = lazy(() => import("./LocalBookView"));
function isLocalBook(book: Book): book is LocalBook {
  return book.id.startsWith("local-") && "filename" in book;
}

export default function BookView(props: { book: Book }) {
  if (props.book.id.startsWith("subscription-")) return <PeriodicalView book={props.book} />;
  if (isLocalBook(props.book)) return <LocalBookView book={props.book} />;
  const address = useTitleAddress();
  const app = useContext(AppContext);
  const [retry, setRetry] = createSignal(0);
  const [chapters, setChapters] = createSignal<Chapter[]>();
  const [failed, setFailed] = createSignal(false);
  let pending: Promise<Chapter[]> | undefined;
  createEffect(
    () => [props.book, retry()] as const,
    ([book]) => {
      if (archiveBookId(book.id)?.shelf !== "audiobooks") return;
      const controller = new AbortController();
      setChapters(undefined);
      setFailed(false);
      pending = audiobookChapters(book, controller.signal)
        .then((rows) => {
          if (!controller.signal.aborted) setChapters(rows);
          return rows;
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
          return [];
        });
      return () => {
        controller.abort();
        pending = undefined;
      };
    },
  );
  async function listen() {
    const book = props.book;
    const request = pending;
    const [queue, saved] = await Promise.all([request, bookPosition(book.id)]);
    if (!request || request !== pending) return;
    const chapter = queue?.find((c) => c.id === saved?.chapter) ?? queue?.[0];
    if (!chapter || !queue) {
      address.set({ tab: "chapters" });
      app.notify("No chapters available. Try Internet Archive under Listening options.");
      return;
    }
    app.player.playTrack(chapter, () => queue);
  }
  // Keep the menu mounted while optional edition links arrive.
  const [ids, setIds] = createSignal<Pick<Book, "gutenbergId" | "standardEbooksId">>({});
  createEffect(
    () => props.book,
    (book) => {
      if (!book.id.startsWith("OL")) {
        setIds({});
        return;
      }
      const controller = new AbortController();
      setIds({});
      void otherEditionIds(book, controller.signal).then((found) => {
        if (!controller.signal.aborted) setIds(found);
      });
      return () => controller.abort();
    },
  );
  const sources = createMemo(() => readingSources(props.book, ids().gutenbergId));
  const [reading, setReading] = createSignal<{ id: string; selection?: Selection }>();

  const details = createFetch(async (signal) => {
    const id = props.book.id;
    if (id.startsWith("appleaudio-"))
      return (
        (await (await import("../sources/appleAudiobooks")).appleAudioDetails(id, signal)) ?? {
          overview: undefined,
          genres: undefined,
          gallery: [],
        }
      );
    const ref = archiveBookId(id);
    if (ref)
      return (
        (await (await import("../sources/archiveBooks")).archiveDetails(ref, signal)) ?? {
          overview: undefined,
          genres: undefined,
          gallery: [],
        }
      );
    return id.startsWith("manga-")
      ? (await import("../sources/anilist")).mangaDetails(id, signal)
      : bookDetails(id, signal);
  });
  const tabs = () => bookTabs(props.book);
  const parts = () =>
    tabs().find(
      (t) =>
        t === "issues" ||
        t === "volumes" ||
        (t === "chapters" && props.book.id.startsWith("manga-")),
    );
  const tab = () => tabs().find((t) => t === address.tab()) ?? tabs()[0];
  return (
    <>
      <Hero
        item={props.book}
        backdrop={<Backdrop poster={largeCover(props.book.art)} />}
        info={
          <Loading fallback={props.book.year}>
            {joinInfo(props.book.year, details().genres?.slice(0, 3).join(" / "))}
          </Loading>
        }
        actions={
          <WatchMenu
            item={props.book}
            ids={ids()}
            original={
              props.book.id.startsWith("manga-")
                ? {
                    name: "MangaDex",
                    url: "https://mangadex.org/titles?q=" + encodeURIComponent(props.book.name),
                  }
                : undefined
            }
            read={sources().length ? () => setReading({ id: props.book.id }) : undefined}
            listen={
              archiveBookId(props.book.id)?.shelf === "audiobooks" ? () => void listen() : undefined
            }
          />
        }
      />
      <Show when={reading()?.id === props.book.id && sources().length}>
        <Reader
          selection={reading()?.selection}
          book={props.book}
          sources={sources()}
          onClose={() => setReading(undefined)}
        />
      </Show>
      <Tabs
        tabs={tabs()}
        labels={BOOK_TAB_LABEL}
        current={tab()}
        onChange={(t) => address.set({ tab: t === tabs()[0] ? undefined : t })}
      />
      <div class={COLUMN}>
        <Show
          when={tab() === parts()}
          fallback={
            <Show
              when={tab() === "chapters"}
              fallback={<BookTabContent tab={tab()} book={props.book} details={details} />}
            >
              <Show
                when={!failed()}
                fallback={
                  <Problem
                    error={null}
                    fallback="Couldn’t load the chapters."
                    retry={() => setRetry((n) => n + 1)}
                  />
                }
              >
                <Show when={chapters()} fallback={<Pending text="Loading chapters…" />}>
                  {(rows) => (
                    <ul class="grid grid-cols-[minmax(0,1fr)] gap-1">
                      <For
                        each={rows()}
                        fallback={
                          <li class="text-muted">
                            No playable chapters found. Try Internet Archive under Listening
                            options.
                          </li>
                        }
                      >
                        {(chapter) => <TrackRow track={chapter} queue={rows} />}
                      </For>
                    </ul>
                  )}
                </Show>
              </Show>
            </Show>
          }
        >
          <Section loading={"Loading " + parts() + "…"}>
            <VolumeList
              source={sources()[0]}
              bookArt={props.book.art}
              open={(selection) => setReading({ id: props.book.id, selection })}
            />
          </Section>
        </Show>
      </div>
    </>
  );
}

type Selection = { edition: string; volumes: Volume[]; index: number };
function VolumeList(props: {
  bookArt?: string;
  source: ReadingSource;
  open: (selection: Selection) => void;
}) {
  const result = createFetch((signal) => loadReading(props.source, signal));
  return (
    <ol class="grid gap-2">
      <For each={result().volumes}>
        {(volume, index) => (
          <ReadingRow
            name={props.source.kind === "scan" ? scanLabel(volume.name) : volume.name}
            art={volume.cover ?? props.bookArt}
            description={volume.description}
            open={() => props.open({ ...result(), index: index() })}
          />
        )}
      </For>
    </ol>
  );
}
