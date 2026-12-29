import {
  createContext,
  createEffect,
  createMemo,
  createSignal,
  For,
  Show,
  useContext,
} from "solid-js";
import CalendarClock from "@lucide/solid/icons/calendar-clock";
import { request } from "../lib/http";
import type { Stream } from "../media";
import { favoriteFeeds } from "../sources/iptv";
import { readGuide, schedule, type Guide, type Programme } from "../sources/xmltv";
import { Dialog } from "../ui/Dialog";

export function createSchedules(enabled: () => boolean, legacy: () => boolean) {
  const [atlas, setAtlas] = createSignal<Guide>(new Map());
  const [kanya, setKanya] = createSignal<Guide>(new Map());
  const [feeds, setFeeds] = createSignal(new Map<string, string>());
  const [now, setNow] = createSignal(Date.now());
  createEffect(legacy, (needed) => {
    if (!needed) return;
    const controller = new AbortController();
    void favoriteFeeds(controller.signal)
      .then(setFeeds)
      .catch(() => {});
    return () => controller.abort();
  });
  createEffect(enabled, (active) => {
    if (!active) return;
    const controller = new AbortController();
    const signal = controller.signal;
    async function load(source: string, save: (guide: Guide) => void) {
      try {
        const response = await request("/api/guide?source=" + source, { signal, timeout: 60000 });
        if (!response.body) return;
        const data = await readGuide(response.body, Date.now());
        if (!signal.aborted) save(data);
      } catch {
        // Guides are optional. Leave the directory and the other source available.
      }
    }
    let nextAtlas = 0,
      nextKanya = 0;
    function refresh() {
      if (document.hidden) return;
      const time = Date.now();
      setNow(time);
      if (time >= nextAtlas) {
        nextAtlas = time + 30 * 60 * 1000;
        void load("atlas", setAtlas);
      }
      if (time >= nextKanya) {
        nextKanya = time + 4 * 60 * 60 * 1000;
        void load("kanya", setKanya);
      }
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    const clock = setInterval(refresh, 30000);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", refresh);
      clearInterval(clock);
      setAtlas(new Map());
      setKanya(new Map());
    };
  });
  return {
    now,
    find: (id: string, stream: Stream) =>
      schedule([atlas(), kanya()], id, stream.feed ?? feeds().get(id + "|" + stream.url), now()),
  };
}
export const Schedules = createContext<ReturnType<typeof createSchedules>>();
export function ScheduleButton(props: { id: string; name: string; stream: Stream }) {
  const guide = useContext(Schedules);
  const [open, setOpen] = createSignal(false);
  const rows = createMemo(() => guide.find(props.id, props.stream));
  return (
    <span class="inline-flex w-11 shrink-0">
      <Show when={rows()}>
        {(programmes) => (
          <>
            <button
              type="button"
              class="icon-btn"
              aria-label={"Schedule for " + props.name}
              title="Program schedule"
              aria-haspopup="dialog"
              onClick={() => setOpen(true)}
            >
              <CalendarClock size={17} />
            </button>
            <Show when={open()}>
              <ScheduleDialog
                rows={programmes()}
                name={props.name}
                now={guide.now()}
                close={() => setOpen(false)}
              />
            </Show>
          </>
        )}
      </Show>
    </span>
  );
}

const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const day = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" });
function ScheduleDialog(props: {
  rows: Programme[];
  name: string;
  now: number;
  close: () => void;
}) {
  const upcoming = createMemo(() => props.rows.filter((row) => row.stop > props.now));
  return (
    <Dialog title={props.name + " schedule"} onClose={props.close} class="w-[min(600px,95vw)]">
      <p class="mt-1 text-sm text-muted">Local time · {time.resolvedOptions().timeZone}</p>
      <ol>
        <For each={upcoming()}>
          {(row, index) => {
            const live = () => row.start <= props.now && props.now < row.stop;
            return (
              <li>
                <Show
                  when={
                    !index() || day.format(upcoming()[index() - 1].start) !== day.format(row.start)
                  }
                >
                  <h3 class="pt-5 pb-2 text-sm font-semibold">{day.format(row.start)}</h3>
                </Show>
                <div
                  class={[
                    "grid grid-cols-[auto_minmax(0,1fr)] gap-4 border-t border-edge py-3",
                    live() && "text-accent",
                  ]}
                >
                  <div class="grid content-start text-sm tabular-nums">
                    <time datetime={new Date(row.start).toISOString()}>
                      {time.format(row.start)}
                    </time>
                    <time class="text-muted" datetime={new Date(row.stop).toISOString()}>
                      {time.format(row.stop)}
                    </time>
                  </div>
                  <div class="wrap-anywhere">
                    <Show when={live()}>
                      <p class="mb-0.5 text-xs font-semibold">On now</p>
                    </Show>
                    <p class="font-semibold">{row.title}</p>
                    <Show when={row.subtitle && row.subtitle !== row.title}>
                      <p class="text-sm">{row.subtitle}</p>
                    </Show>
                    <Show when={row.description && row.description !== row.title}>
                      <p class="mt-1 text-sm text-muted">{row.description}</p>
                    </Show>
                  </div>
                </div>
              </li>
            );
          }}
        </For>
      </ol>
    </Dialog>
  );
}
