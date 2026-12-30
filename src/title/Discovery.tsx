import {
  useContext,
  onCleanup,
  createMemo,
  createEffect,
  createSignal,
  For,
  Show,
  lazy,
} from "solid-js";
import type { Book } from "../media";
import { readingBookmark, type ReadingPosition } from "../storage";
import { AppContext } from "../app/context";
import { TabPending } from "../ui/Status";
import {
  lastOpenedIndex,
  resumeIndex,
  discoverArchive,
  mergeParts,
  type ArchivePart,
} from "../sources/discovery";
import type { Volume } from "../sources/reading";
import { BookmarkList } from "./BookmarkList";
import { ReadingRow } from "./ReadingParts";
import type { JSX } from "@solidjs/web";

const Reader = lazy(() => import("./Reader"));

export function ReadingList<T extends Pick<Volume, "name" | "chapterNumber">>(props: {
  book: Book;
  rows: T[];
  total?: number;
  search: (part: string) => void;
  searchName: string;
  resume: { pending: () => boolean; cancel: () => void };
  openOriginal?: (row: T) => void;
  openArchive?: (title: string, read: () => void) => void;
  openMerged?: (rows: (T | ArchivePart)[], index: number) => void;
  readerOpen?: boolean;
  children: (row: T, open: () => void, chosen: () => boolean) => JSX.Element;
}) {
  const app = useContext(AppContext);
  const [archive, setArchive] = createSignal<ArchivePart[]>();
  const [ready, setReady] = createSignal(false);
  onCleanup(() => props.resume.cancel());
  const [selected, setSelected] = createSignal<ArchivePart>();
  createEffect(
    () => props.book,
    (book) => {
      const controller = new AbortController();
      setArchive(undefined);
      setReady(false);
      // A slow enrichment request should not prevent reading the primary catalog.
      const timer = setTimeout(() => setReady(true), 2500);
      void discoverArchive(book, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) setArchive(items);
        })
        .catch(() => {
          if (!controller.signal.aborted) setArchive([]);
        });
      return () => {
        clearTimeout(timer);
        controller.abort();
      };
    },
  );
  const matches = createMemo(() =>
    mergeParts(props.book, props.rows, archive() ?? [], props.total),
  );
  function bookmark() {
    return readingBookmark(props.book.id + "/" + (props.book.language ?? ""));
  }
  async function latestPosition() {
    const mark = bookmark();
    const kind = await mark.last();
    return kind === "scan" || kind === "manga" || kind === "release" ? mark.read(kind) : undefined;
  }
  const [position, setPosition] = createSignal<ReadingPosition>();
  const highlighted = createMemo(() => {
    const queue = matches().readable;
    return queue[lastOpenedIndex(queue, position())];
  });
  // Page turns can move to another release while the list is behind the reader.
  let revision = 0;
  createEffect(
    () => [props.book, props.readerOpen] as const,
    ([, open]) => {
      if (open) return;
      const request = ++revision;
      void latestPosition().then((saved) => {
        if (request === revision) setPosition(saved);
      });
      return () => {
        revision++;
      };
    },
  );
  const [reveal, setReveal] = createSignal(true);
  function bookmarkIndex() {
    if (!reveal() || props.resume.pending() || props.readerOpen) return -1;
    const row = highlighted();
    // Search-only gaps are visible rows but are absent from the reader queue.
    return row ? matches().rows.indexOf(row) : undefined;
  }
  function activate(row: T | ArchivePart) {
    setReveal(false);
    props.resume.cancel();
    const queue = matches().readable;
    const index = queue.indexOf(row);
    if (index < 0) return;
    // Remember external and PDF choices without replacing the reader's page bookmark.
    const opened = {
      edition: props.book.id,
      page: 1,
      volume: "name" in row ? row.name : row.title,
      chapter: "chapter" in row && typeof row.chapter === "string" ? row.chapter : undefined,
      archiveId: "id" in row ? row.id : undefined,
    };
    revision++;
    setPosition(opened);
    void bookmark()
      .save("release", opened)
      .catch(() => app.notify("Couldn’t save your reading position."));
    if (props.openMerged) props.openMerged(queue, index);
    else if ("name" in row) props.openOriginal?.(row);
    else if (props.openArchive) props.openArchive(row.title, () => setSelected(row));
  }
  createEffect(
    () => props.resume.pending() && (archive() !== undefined || (ready() && props.rows.length > 0)),
    (ready) => {
      if (!ready) return;
      let cancelled = false;
      async function resume() {
        const saved = await latestPosition();
        if (cancelled || !props.resume.pending()) return;
        const queue = matches().readable;
        // Wait for discovery before falling back from a saved Archive release.
        if (saved?.archiveId && archive() === undefined) {
          setReady(false);
          return;
        }
        const next = queue[resumeIndex(queue, saved)];
        if (next) activate(next);
        else {
          props.resume.cancel();
          app.notify("No readable releases found. Try another provider.");
        }
      }
      void resume();
      return () => {
        cancelled = true;
      };
    },
  );
  return (
    <>
      <Show when={props.resume.pending()}>
        <TabPending label="reader" />
      </Show>
      <BookmarkList index={bookmarkIndex()} class="grid gap-2">
        <For each={matches().rows}>
          {(row) => {
            if ("search" in row)
              return (
                <ReadingRow
                  name={row.search}
                  art={props.book.art}
                  description={"Search " + props.searchName}
                  open={() => props.search(row.search)}
                />
              );
            const open = () => activate(row);
            if ("name" in row) return props.children(row, open, () => highlighted() === row);
            return (
              <ReadingRow
                chosen={highlighted() === row}
                name={row.title}
                art={"https://archive.org/services/img/" + row.id}
                open={open}
              />
            );
          }}
        </For>
      </BookmarkList>
      <Show when={selected()} keyed>
        {(item) => (
          <Reader
            book={{ kind: "book", space: "books", name: item.title, id: "archive-" + item.id }}
            sources={[{ kind: "scan", id: item.id }]}
            onClose={() => setSelected(undefined)}
          />
        )}
      </Show>
    </>
  );
}
