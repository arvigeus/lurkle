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
import { ServiceError } from "../lib/http";
import { openExternal } from "../lib/url";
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
import { ReadingRow, ProviderSearch } from "./ReadingParts";
import { useReadingSelection } from "./readingSelection";
import { BookmarkList } from "./BookmarkList";
import { ReadingList } from "./Discovery";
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
  const [audioChapter, setAudioChapter] = createSignal<string | null>();
  createEffect(
    () => [props.book, app.player.now()] as const,
    ([book, now]) => {
      if (archiveBookId(book.id)?.shelf !== "audiobooks") return;
      if (now?.kind === "track" && now.track.kind === "chapter" && now.track.bookId === book.id) {
        setAudioChapter(now.track.id);
        return;
      }
      let cancelled = false;
      void bookPosition(book.id).then((saved) => {
        if (!cancelled) setAudioChapter(saved?.chapter ?? null);
      });
      return () => {
        cancelled = true;
      };
    },
  );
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

  const [chapterTotal, setChapterTotal] = createSignal<{ id: string; total?: number }>();
  const details = createFetch(async (signal) => {
    const id = props.book.id;
    if (id.startsWith("appleaudio-"))
      return (
        (await (
          await import("../sources/appleAudiobooks")
        )
          .appleAudioDetails(id, signal)
          .catch((error) => {
            if (
              signal.aborted ||
              !(error instanceof ServiceError) ||
              (error.status !== 503 && error.status !== 502 && error.status !== 429)
            )
              throw error;
            app.notify(error.message);
            return undefined;
          })) ?? {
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
    if (id.startsWith("manga-")) {
      const data = await (await import("../sources/anilist")).mangaDetails(id, signal);
      if (!signal.aborted) setChapterTotal({ id, total: data.chapters });
      return data;
    }
    return bookDetails(id, signal);
  });
  const tabs = () => bookTabs(props.book);
  const parts = () =>
    tabs().find(
      (t) =>
        t === "issues" ||
        t === "volumes" ||
        (t === "chapters" && props.book.id.startsWith("manga-")),
    );
  const provider = useReadingSelection(() => props.book, parts);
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
            builtin={parts() ? provider.builtin() : undefined}
            selected={provider.selected()}
            onSelect={parts() ? provider.select : undefined}
            read={
              parts()
                ? provider.resume.start
                : sources().length
                  ? () => setReading({ id: props.book.id })
                  : undefined
            }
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
                    <BookmarkList
                      index={
                        audioChapter() === undefined
                          ? undefined
                          : rows().findIndex((row) => row.id === audioChapter())
                      }
                      class="grid grid-cols-[minmax(0,1fr)] gap-1"
                    >
                      <For
                        each={rows()}
                        fallback={
                          <li class="text-muted">
                            No playable chapters found. Try Internet Archive under Listening
                            options.
                          </li>
                        }
                      >
                        {(chapter) => (
                          <TrackRow
                            track={chapter}
                            queue={rows}
                            highlighted={chapter.id === audioChapter()}
                          />
                        )}
                      </For>
                    </BookmarkList>
                  )}
                </Show>
              </Show>
            </Show>
          }
        >
          <ProviderSearch provider={provider.selected()} open={provider.open} />
          <Section loading={"Loading " + parts() + "…"}>
            <VolumeList
              readerOpen={reading()?.id === props.book.id}
              resume={provider.resume}
              source={sources()[0]}
              book={props.book}
              total={chapterTotal()?.id === props.book.id ? chapterTotal()?.total : undefined}
              search={provider.search}
              searchName={provider.searchName()}
              externalProvider={!!provider.selected()}
              open={(selection) => {
                const volume = selection.volumes[selection.index];
                const read = () => {
                  if (volume.external) return openExternal(volume.external);
                  // Only hosted releases can participate in the reader's next/previous navigation.
                  const volumes = selection.volumes.filter((v) => !v.external);
                  setReading({
                    id: props.book.id,
                    selection: {
                      edition: selection.edition,
                      volumes,
                      index: volumes.indexOf(volume),
                    },
                  });
                };
                provider.open(
                  volume.chapter || volume.archiveScan ? volume.name : scanLabel(volume.name),
                  read,
                );
              }}
            />
          </Section>
        </Show>
      </div>
    </>
  );
}

type Selection = { edition: string; volumes: Volume[]; index: number };
function VolumeList(props: {
  readerOpen: boolean;
  resume: ReturnType<typeof useReadingSelection>["resume"];
  book: Book;
  total?: number;
  search: (part: string) => void;
  searchName: string;
  externalProvider: boolean;
  source: ReadingSource;
  open: (selection: Selection) => void;
}) {
  const [retry, setRetry] = createSignal(0);
  const result = createFetch(async (signal) => {
    retry();
    try {
      return { ...(await loadReading(props.source, signal)), error: undefined };
    } catch (error) {
      return { error, edition: "", volumes: [] as Volume[] };
    }
  });
  return (
    <>
      <Show when={result().error}>
        <Problem
          error={result().error}
          fallback="Couldn’t load the main list."
          retry={() => setRetry((n) => n + 1)}
        />
      </Show>
      <ReadingList
        book={props.book}
        rows={result().volumes}
        readerOpen={props.readerOpen}
        resume={props.resume}
        total={props.total}
        search={props.search}
        searchName={props.searchName}
        openMerged={(rows, index) =>
          props.open({
            edition: result().edition || props.book.id,
            volumes: rows.map((row) =>
              "name" in row
                ? row
                : {
                    name: row.title,
                    archiveScan: row.id,
                    origin: "https://archive.org/details/" + row.id,
                    count: 0,
                  },
            ),
            index,
          })
        }
      >
        {(volume, open, chosen) => (
          <ReadingRow
            chosen={chosen()}
            name={props.source.kind === "scan" ? scanLabel(volume.name) : volume.name}
            art={volume.cover ?? props.book.art}
            description={volume.description}
            action={volume.external && !props.externalProvider ? "Open external link" : undefined}
            open={open}
          />
        )}
      </ReadingList>
    </>
  );
}
