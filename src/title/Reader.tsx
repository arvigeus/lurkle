import { createMemo, createEffect, createSignal, For, onSettled, Show } from "solid-js";
import ChevronLeft from "@lucide/solid/icons/chevron-left";
import ChevronRight from "@lucide/solid/icons/chevron-right";
import { ReaderHeader } from "./ReadingParts";
import ZoomIn from "@lucide/solid/icons/zoom-in";
import ZoomOut from "@lucide/solid/icons/zoom-out";

import type { Book } from "../media";
import {
  expandArchiveScan,
  scanLabel,
  loadReading,
  type ReadingSource,
  type Volume,
} from "../sources/reading";
import { archiveChapter } from "../sources/discovery";
import { releasePages } from "../sources/mangadex";
import { readingBookmark } from "../storage";
import { Pending, Problem } from "../ui/Status";

type DocumentState = {
  kind: ReadingSource["kind"];
  edition: string;
  volumes: Volume[];
  volume: number;
  page: number;
  rtl: boolean;
};

export default function Reader(props: {
  book: Book;
  sources: ReadingSource[];
  selection?: { edition: string; volumes: Volume[]; index: number };
  onClose: () => void;
}) {
  let dialog!: HTMLDialogElement;
  let viewport!: HTMLDivElement;
  const bookmark = readingBookmark(props.book.id + "/" + (props.book.language ?? ""));
  const [source, setSource] = createSignal<number>();
  const [retry, setRetry] = createSignal(0);
  const [doc, setDoc] = createSignal<DocumentState>();
  const [error, setError] = createSignal<unknown>();
  const [broken, setBroken] = createSignal(false);
  const [loading, setLoading] = createSignal(false);
  const [unsaved, setUnsaved] = createSignal(false);
  const [zoom, setZoom] = createSignal(1);
  const volume = () => doc()?.volumes[doc()?.volume ?? 0];
  const page = () => doc()?.page ?? 1;
  const count = () => volume()?.count ?? 1;
  const current = () => props.sources[source() ?? 0];

  const manga = () => current().kind === "manga";
  const rtl = () => doc()?.rtl ?? false;
  const [refresh, setRefresh] = createSignal(0);
  const external = () =>
    volume()?.origin ??
    (manga()
      ? volume()?.chapter
        ? "https://mangadex.org/chapter/" + volume()?.chapter
        : "https://mangadex.org/titles?q=" + encodeURIComponent(props.book.name)
      : current().kind === "text"
        ? "https://www.gutenberg.org/ebooks/" + current().id
        : "https://archive.org/details/" + (doc()?.edition ?? current().id));
  onSettled(() => dialog.showModal());

  createEffect(
    () => [source(), props.sources, retry()] as const,
    ([selected, sources]) => {
      const controller = new AbortController();
      const { signal } = controller;
      setDoc(undefined);
      setError(undefined);
      setZoom(1);
      async function open() {
        if (selected === undefined) {
          const last = await bookmark.last();
          if (signal.aborted) return;
          const index = sources.findIndex((s) => s.kind === last);
          if (index > 0) {
            setSource(index);
            return;
          }
        }
        const choice = sources[selected ?? 0];
        const saved = await bookmark.read(choice.kind);
        if (signal.aborted) return;
        const result = props.selection ?? (await loadReading(choice, signal, saved?.edition));
        if (signal.aborted) return;
        let found = -1;
        if (result.edition === saved?.edition) {
          if (saved.archiveId)
            found = result.volumes.findIndex((v) => v.archiveScan === saved.archiveId);
          if (saved.chapter) found = result.volumes.findIndex((v) => v.chapter === saved.chapter);
          // A translation may be replaced while the chapter itself is still listed.
          if (found < 0) found = result.volumes.findIndex((v) => v.name === saved.volume);
        }
        const volume = props.selection?.index ?? Math.max(0, found);
        const page =
          found === volume && saved && Number.isSafeInteger(saved.page)
            ? Math.max(1, Math.min(result.volumes[volume].count || saved.page, saved.page))
            : 1;
        const volumes = result.volumes.slice();
        if (
          found === volume &&
          saved?.archiveId &&
          volumes[volume].archiveScan === saved.archiveId
        ) {
          volumes[volume] = { ...volumes[volume], resumeScan: saved.volume };
        }
        setDoc({
          ...result,
          volumes,
          kind: choice.kind,
          volume,
          page,
          rtl: choice.kind === "manga" && saved?.rtl !== false,
        });
      }
      void open().catch((reason) => {
        if (signal.aborted) return;
        if (selected === undefined && sources.length > 1) setSource(1);
        else setError(reason);
      });
      return () => controller.abort();
    },
  );

  // Archive discoveries stay lightweight until the reader reaches them.
  createEffect(
    createMemo(() => [volume()?.archiveScan, refresh()] as const, {
      equals: (a, b) => a[0] === b[0] && a[1] === b[1],
    }),
    ([id]) => {
      if (!id || volume()?.image) return;
      const controller = new AbortController();
      void loadReading({ kind: "scan", id }, controller.signal)
        .then(({ volumes }) => {
          if (controller.signal.aborted) return;
          setDoc((state) => {
            if (!state || state.volumes[state.volume].archiveScan !== id) return state;
            return { ...state, ...expandArchiveScan(state, volumes) };
          });
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setBroken(true);
            setLoading(false);
          }
        });
      return () => controller.abort();
    },
  );
  // Fetch a fresh delivery host only when the selected chapter changes.
  createEffect(
    createMemo(() => [volume()?.chapter, refresh()] as const, {
      equals: (a, b) => a[0] === b[0] && a[1] === b[1],
    }),
    ([chapter]) => {
      if (!chapter) return;
      const controller = new AbortController();
      const currentVolume = volume();
      const number = currentVolume?.chapterNumber;
      const unique =
        number !== undefined &&
        doc()?.volumes.filter((v) => v.chapterNumber === number).length === 1;
      void releasePages(chapter, currentVolume?.alternatives ?? [], controller.signal)
        .catch(async (error) => {
          controller.signal.throwIfAborted();
          if (unique) {
            const scan = await archiveChapter(props.book, number, controller.signal);
            if (scan) return scan;
          }
          throw error;
        })
        .then((release) => {
          if (controller.signal.aborted) return;
          setDoc((state) => {
            if (!state || state.volumes[state.volume].chapter !== chapter) return state;
            const volumes = state.volumes.map((v) =>
              v.chapter === chapter ? { ...v, ...release } : v,
            );
            return { ...state, volumes, page: Math.min(state.page, release.count) };
          });
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setBroken(true);
            setLoading(false);
          }
        });
      return () => controller.abort();
    },
  );
  function save(state: DocumentState) {
    void bookmark
      .save(state.kind, {
        edition: state.edition,
        volume: state.volumes[state.volume].name,
        chapter: state.volumes[state.volume].chapter,
        archiveId: state.volumes[state.volume].archiveId,
        rtl: state.rtl,
        page: state.page,
      })
      .catch(() => setUnsaved(true));
  }
  createEffect(doc, (state) => {
    setBroken(false);
    setLoading(
      !!state &&
        (!!state.volumes[state.volume].image ||
          !!state.volumes[state.volume].archiveScan ||
          state.kind === "manga"),
    );
    if (!state) return;
    viewport?.scrollTo({ top: 0, left: 0 });
    if (!state.volumes[state.volume].archiveScan) save(state);
  });
  function move(to: number, volume = doc()?.volume ?? 0) {
    const state = doc();
    if (!state || !Number.isInteger(to) || !state.volumes[volume]) return;
    // Zero requests the final page of an Archive scan whose length is still unknown.
    const page =
      !state.volumes[volume].count && to === 0
        ? 0
        : Math.max(1, Math.min(to, state.volumes[volume].count));
    if (state.volume !== volume || state.page !== page) setDoc({ ...state, page, volume });
  }
  function step(by: number) {
    const state = doc();
    if (!state || !count()) return;
    const target = state.page + by;
    if (target < 1 && state.volume > 0)
      move(state.volumes[state.volume - 1].count, state.volume - 1);
    else if (target > count() && state.volume + 1 < state.volumes.length) move(1, state.volume + 1);
    else move(target);
  }
  let touch: { x: number; y: number } | undefined;
  return (
    <dialog
      ref={dialog}
      aria-label={"Reading " + props.book.name}
      class="m-0 size-full max-h-none max-w-none bg-deep p-0 text-fg backdrop:bg-black"
      onClose={props.onClose}
      onKeyDown={(event) => {
        if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)
          return;
        if (["ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(event.key)) {
          event.preventDefault();
          step(
            event.key.startsWith("Arrow")
              ? (event.key === "ArrowLeft") === rtl()
                ? 1
                : -1
              : event.key === "PageUp"
                ? -1
                : 1,
          );
        }
      }}
    >
      <div class="flex h-full flex-col">
        <ReaderHeader
          name={props.book.name}
          part={
            manga()
              ? volume()?.name
              : (doc()?.volumes.length ?? 0) > 1 || props.selection
                ? scanLabel(volume()?.name ?? "")
                : undefined
          }
          url={external()}
          close={() => dialog.close()}
        >
          <Show when={props.sources.length > 1}>
            <select
              aria-label="Edition"
              class="h-11 max-w-[30vw] truncate bg-panel text-sm text-muted"
              onChange={(event) => setSource(Number(event.currentTarget.value))}
            >
              <For each={props.sources}>
                {(s, i) => (
                  <option selected={i() === (source() ?? 0)} value={i()}>
                    {s.kind === "scan" ? "Scan" : "Plain text"}
                  </option>
                )}
              </For>
            </select>
          </Show>
          <Show when={manga() && doc()}>
            {(state) => (
              <button
                type="button"
                class="btn text-sm"
                aria-label="Right-to-left reading"
                aria-pressed={rtl() ? "true" : "false"}
                title="Switch reading direction"
                onClick={() => setDoc({ ...state(), rtl: !rtl() })}
              >
                {rtl() ? "RTL" : "LTR"}
              </button>
            )}
          </Show>
        </ReaderHeader>
        <div
          ref={viewport}
          class="scrollbar-thin relative min-h-0 flex-1 overflow-auto overscroll-contain"
          onTouchStart={(event) => {
            const t = event.touches[0];
            touch =
              event.touches.length === 1 && zoom() === 1
                ? { x: t.clientX, y: t.clientY }
                : undefined;
          }}
          onTouchEnd={(event) => {
            const t = event.changedTouches[0];
            if (touch) {
              const dx = t.clientX - touch.x;
              if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(t.clientY - touch.y) * 2)
                step(dx > 0 === rtl() ? 1 : -1);
            }
            touch = undefined;
          }}
        >
          <Show
            when={doc()}
            keyed
            fallback={
              <div class="grid h-full place-items-center px-6">
                <Show when={error()} fallback={<Pending text="Opening book…" />}>
                  {(reason) => (
                    <Problem
                      error={reason()}
                      fallback="Couldn’t open this edition. Try the original or another reading option."
                      retry={() => setRetry((n) => n + 1)}
                    />
                  )}
                </Show>
              </div>
            }
          >
            {(state) => {
              const v = state.volumes[state.volume];
              return (
                <Show
                  when={!v.text}
                  fallback={
                    <article
                      dir="auto"
                      class="mx-auto max-w-[68ch] px-6 py-8 leading-[1.75] whitespace-pre-wrap wrap-anywhere"
                      style={{ "font-family": "Georgia, serif", "font-size": 18 * zoom() + "px" }}
                    >
                      {v.text?.[state.page - 1]}
                    </article>
                  }
                >
                  <>
                    <Show when={loading()}>
                      <div class="absolute inset-0 grid place-items-center">
                        <Pending text="Loading page…" />
                      </div>
                    </Show>
                    <Show
                      when={!broken()}
                      fallback={
                        <div class="grid h-full place-items-center px-6">
                          <Problem
                            error={null}
                            fallback="This page couldn’t load. Try another page or open the original."
                            retry={() => {
                              setDoc({ ...state });
                              if (v.chapter || v.archiveScan) setRefresh((n) => n + 1);
                            }}
                          />
                        </div>
                      }
                    >
                      <Show when={v.image}>
                        {(image) => (
                          <img
                            class="mx-auto block max-w-none object-contain select-none"
                            style={{ width: zoom() * 100 + "%", height: zoom() * 100 + "%" }}
                            src={image()(state.page)}
                            alt={"Page " + state.page}
                            draggable={false}
                            onLoad={() => {
                              if (doc() === state) {
                                setLoading(false);
                              }
                            }}
                            onError={() => {
                              if (doc() === state) {
                                setLoading(false);
                                setBroken(true);
                              }
                            }}
                          />
                        )}
                      </Show>
                    </Show>
                  </>
                </Show>
              );
            }}
          </Show>
        </div>
        <Show when={unsaved()}>
          <p role="alert" class="text-center text-sm text-accent">
            Couldn’t save this page on this device.
          </p>
        </Show>
        <Show when={doc() && count() > 0}>
          <footer
            dir={rtl() ? "rtl" : "ltr"}
            class="flex items-center justify-center gap-2 border-t border-line bg-panel px-2 pt-1 pb-[max(4px,env(safe-area-inset-bottom))] max-sm:gap-0"
          >
            <button
              type="button"
              aria-label="Previous page"
              class="icon-btn"
              disabled={page() === 1 && doc()?.volume === 0}
              onClick={() => step(-1)}
            >
              <ChevronLeft class={rtl() ? "rotate-180" : ""} size={23} />
            </button>
            <form
              dir="ltr"
              class="flex items-center gap-1.5 text-sm tabular-nums"
              onSubmit={(event) => {
                event.preventDefault();
                const input = event.currentTarget.querySelector("input")!;
                move(input.valueAsNumber);
                input.blur();
                dialog.focus();
              }}
            >
              <input
                aria-label="Page number"
                type="number"
                min="1"
                max={count()}
                value={page()}
                class="h-9 w-15 rounded-control bg-raised px-1 text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                onFocus={(event) => event.currentTarget.select()}
                onBlur={(event) => {
                  const input = event.currentTarget;
                  if (input.value && input.validity.valid) move(input.valueAsNumber);
                  else input.value = String(page());
                }}
              />
              <span class="text-muted">/ {count()}</span>
            </form>
            <input
              aria-label="Page slider"
              class="seek mx-3 min-w-0 max-w-96 flex-1 max-sm:hidden"
              type="range"
              min="1"
              max={count()}
              value={page()}
              style={{ "--played": ((page() - 1) / Math.max(1, count() - 1)) * 100 + "%" }}
              onChange={(event) => move(event.currentTarget.valueAsNumber)}
            />
            <button
              type="button"
              aria-label="Next page"
              class="icon-btn"
              disabled={page() === count() && doc()?.volume === (doc()?.volumes.length ?? 1) - 1}
              onClick={() => step(1)}
            >
              <ChevronRight class={rtl() ? "rotate-180" : ""} size={23} />
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              class="icon-btn ml-2"
              disabled={zoom() <= 1}
              onClick={() => setZoom((z) => z - 0.25)}
            >
              <ZoomOut size={19} />
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              class="icon-btn"
              disabled={zoom() >= 3}
              onClick={() => setZoom((z) => z + 0.25)}
            >
              <ZoomIn size={19} />
            </button>
          </footer>
        </Show>
      </div>
    </dialog>
  );
}
