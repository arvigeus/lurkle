import { threadedCores } from "./systems";
import { useSearchParams, useLocation } from "@solidjs/router";
import { AppContext } from "../app/context";
import { param, rememberedSearch } from "../browse/address";
import { createEffect, useContext, createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { webMetadata, storeGame, library, readGames, saved, setSaved, type Entry } from "./library";
import { del } from "idb-keyval";
import X from "@lucide/solid/icons/x";
import Plus from "@lucide/solid/icons/plus";
import Check from "@lucide/solid/icons/check";
import Play from "@lucide/solid/icons/play";
import Upload from "@lucide/solid/icons/upload";
import ExternalLink from "@lucide/solid/icons/external-link";
import Star from "@lucide/solid/icons/star";
import { Toolbar } from "../browse/Toolbar";
import { GRID } from "../browse/TitleCard";
import { Dialog } from "../ui/Dialog";
import { GamePage, GameArt, systemLabel } from "./GamePage";
import ChevronDown from "@lucide/solid/icons/chevron-down";
import { openExternal, secure } from "../lib/url";
import {
  gameHoverText,
  fingerprint,
  identifySystem,
  loadCatalog,
  systems,
  type Game,
} from "./catalog";

const installed = (g: Game) => !!(g.file || g.url);
const pageSize = 60;
const catalogSystems = systems.filter((s) => s.catalog);
const views = [
  { value: "", label: "All games" },
  { value: "installed", label: "Installed" },
  { value: "missing", label: "Not installed" },
];

export default function GamesSpace() {
  const [catalog, setCatalog] = createSignal(new Map<string, Game>());

  const [pending, setPending] = createSignal(catalogSystems.length);
  const [failed, setFailed] = createSignal<string[]>([]);
  const [query, setQuery] = createSignal("");
  const app = useContext(AppContext);
  const [search, setSearch] = useSearchParams();
  const address = useLocation();
  const platform = () => {
    const value = param(search, "system");
    return value === "Web" || systems.some((system) => system.name === value) ? value : "";
  };
  const status = () =>
    views.find((view) => view.value === param(search, "installation"))?.value ?? "";
  const [progress, setProgress] = createSignal("");
  const [report, setReport] = createSignal("");
  createEffect(
    () => {
      const params = new URLSearchParams(address.search);
      params.delete("game");
      return rememberedSearch(params.toString());
    },
    (value) => app.remember("games", value),
  );
  const [stars, setStars] = createSignal(false);
  const [limit, setLimit] = createSignal(pageSize);
  type View = "" | "add" | "edit" | "play";
  const [modal, setModal] = createSignal<View>("");
  const selected = () => param(search, "game");
  function openGame(id: string) {
    show("");
    if (selected() !== id) setSearch({ game: id }, { replace: !!selected() });
  }
  function closeGame() {
    show("");
    setSearch({ game: undefined }, { replace: true });
  }
  const [error, setError] = createSignal("");
  const [storageError, setStorageError] = createSignal(false);
  const [ready, setReady] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  let scroll!: HTMLDivElement;
  let sentinel!: HTMLDivElement;
  function reset() {
    setLimit(pageSize);
    scroll.scrollTop = 0;
  }
  function show(view: View) {
    setError("");
    setReport("");
    if (view === "add") setImportSystem(platform() === "Web" ? "" : platform());
    setModal(view);
  }
  onSettled(() => {
    readGames()
      .then((rows) => {
        setSaved(new Map(rows.map((g) => [g.id, g])));
        setReady(true);
      })
      .catch(() => setStorageError(true));
    void loadCatalogs();
  });
  async function loadCatalogs() {
    const queue = catalogSystems
      .slice()
      .sort((a, b) => Number(b.name === platform()) - Number(a.name === platform()));
    while (queue.length) {
      const batch = queue.splice(0, 5);
      const results = await Promise.all(
        batch.map((system) =>
          loadCatalog(system).catch(() => {
            setFailed((old) => [...old, system.name]);
            return [];
          }),
        ),
      );
      setCatalog((old) => {
        const next = new Map(old);
        for (const games of results)
          for (const [id, game] of games) if (!next.has(id)) next.set(id, game);
        return next;
      });
      setPending((n) => n - batch.length);
    }
  }
  const [importSystem, setImportSystem] = createSignal("");
  const [bios, setBios] = createSignal<File | undefined>(() => (selected(), undefined));
  const all = createMemo(() => {
    const games = new Map<string, Entry>(catalog());
    for (const [id, entry] of saved()) {
      const match = catalog().get(id);
      games.set(id, match && match.system === entry.system ? { ...entry, ...match } : entry);
    }
    return games;
  });
  const current = () => all().get(selected());
  const sorted = createMemo(() =>
    Array.from(all().values()).sort(
      (a, b) => Number(installed(b)) - Number(installed(a)) || a.title.localeCompare(b.title),
    ),
  );
  const filtered = createMemo(() => {
    const term = query().toLowerCase();
    const list = sorted();
    return list.filter(
      (g) =>
        (!platform() || platform() === g.system) &&
        (!status() || installed(g) === (status() === "installed")) &&
        (!stars() || g.favorite) &&
        g.title.toLowerCase().includes(term),
    );
  });
  createEffect(
    () => [limit(), filtered().length] as const,
    ([count, total]) => {
      if (count >= total) return;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry?.isIntersecting) {
            observer.disconnect();
            setLimit(count + pageSize);
          }
        },
        { root: scroll, rootMargin: "480px" },
      );
      observer.observe(sentinel);
      return () => observer.disconnect();
    },
  );
  async function save(entry: Entry, remove = false) {
    setBusy(true);
    try {
      const keep = !remove && (installed(entry) || entry.favorite);
      if (keep) entry = await storeGame(entry);
      else await del(entry.id, library);
      setSaved((old) => {
        const next = new Map(old);
        if (keep) next.set(entry.id, entry);
        else next.delete(entry.id);
        return next;
      });
      if (remove) {
        closeGame();
      } else {
        openGame(entry.id);
      }
    } catch {
      setError("Could not update browser storage. Check available space and site permissions.");
    } finally {
      setBusy(false);
    }
  }
  async function install(files: File[]) {
    if (!files.length) return;
    setBusy(true);
    setError("");
    setReport("");
    const added = new Map<string, Entry>();
    const errors: string[] = [];
    let duplicates = 0;
    let last = "";
    for (const [index, file] of files.entries()) {
      setProgress("Importing " + (index + 1) + " of " + files.length + "…");
      const system = identifySystem(
        file.name,
        modal() === "add" ? importSystem() : current()?.system,
      );
      if (!system) {
        errors.push(
          file.name + " — unsupported format or ambiguous extension. Select a compatible system.",
        );
        continue;
      }
      if (!file.size || file.size > 1024 ** 3) {
        errors.push(file.name + " — empty or over 1 GiB");
        continue;
      }
      try {
        const id = await fingerprint(file, system);
        last = id;
        const existing = all().get(id);
        if (existing?.file || added.has(id)) {
          duplicates++;
          continue;
        }
        const entry = await storeGame({
          title: file.name.replace(/\.[^.]+$/, ""),
          ...(existing?.system === system.name ? existing : { favorite: existing?.favorite }),
          system: system.name,
          id,
          file,
        });
        added.set(id, entry);
      } catch {
        errors.push(file.name + " — check the file and available storage");
      }
    }
    if (added.size) setSaved((old) => new Map([...old, ...added]));
    setProgress("");
    setBusy(false);
    if (files.length === 1 && !errors.length) {
      openGame(last);
    } else {
      const summary =
        added.size +
        " imported · " +
        duplicates +
        " already installed · " +
        errors.length +
        " failed";
      setReport(summary);
      setError(errors.join("\n"));
    }
  }
  async function addLink(form: HTMLFormElement) {
    const data = new FormData(form);
    const url = secure(data.get("url"));

    const title = (data.get("title") as string).trim();
    if (!title || !url) {
      setError("Enter a name and a valid HTTPS address.");
      return;
    }
    const previous = editing();
    setBusy(true);
    const metadata = await webMetadata(url);
    if (!form.isConnected) {
      setBusy(false);
      return;
    }
    await save({
      ...previous,
      id: previous?.id ?? crypto.randomUUID(),
      title,
      url,
      art: metadata.art ?? (previous?.url === url ? previous.art : undefined),
      icon: metadata.icon ?? (previous?.url === url ? previous.icon : undefined),
      description:
        metadata.description ?? (previous?.url === url ? previous.description : undefined),
      system: "Web",
    });
  }
  const editing = () => (modal() === "edit" ? current() : undefined);
  function upload(compact = false) {
    return (
      <label
        class={
          compact
            ? "btn btn-primary relative min-h-11 min-w-32 cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent"
            : "block space-y-2"
        }
      >
        {compact && <Upload size={19} aria-hidden="true" />}
        <span class="font-semibold">{compact ? "Add ROM" : "Add ROMs"}</span>
        <input
          class={
            compact
              ? "absolute inset-0 size-full cursor-pointer opacity-0"
              : "field file:mr-3 file:text-accent"
          }
          type="file"
          multiple={!compact}
          disabled={!ready() || busy()}
          // The Files picker can disable unknown ROM extensions. Validate after selection.
          onChange={(e) => {
            const files = Array.from(e.currentTarget.files ?? []);
            e.currentTarget.value = "";
            void install(files);
          }}
        />
        <Show when={!compact}>
          <span class="block text-sm text-muted">
            Choose files up to 1 GiB each. Select a system for shared formats like .bin, .iso and
            .zip. Each checksum identifies a game. Files stay in this browser and clearing site data
            removes them.
          </span>
          <span class="block text-sm text-accent" role="status">
            {progress() || report()}
          </span>
        </Show>
      </label>
    );
  }
  return (
    <div class="absolute inset-0 flex flex-col">
      <div class="contents" inert={!!current()}>
        <Toolbar
          heading={
            <label class="relative inline-flex max-w-full items-center gap-1.5 rounded-control has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-accent">
              <span class="truncate" aria-hidden="true">
                {systemLabel(platform()) || "Games"}
              </span>
              <ChevronDown size={22} class="shrink-0 text-muted" aria-hidden="true" />
              <select
                aria-label="System"
                class="absolute inset-0 size-full cursor-pointer appearance-none opacity-0 [&_option]:bg-panel [&_option]:text-base"
                onChange={(e) => {
                  setSearch({ system: e.currentTarget.value || undefined });
                  reset();
                }}
              >
                <option selected={!platform()} value="">
                  All systems
                </option>
                {systems.map((s) => (
                  <option selected={platform() === s.name} value={s.name}>
                    {systemLabel(s.name)}
                  </option>
                ))}
                <option selected={platform() === "Web"}>Web</option>
              </select>
            </label>
          }
          searchLabel="Search games"
          query={query()}
          onQuery={(q) => {
            setQuery(q);
            reset();
          }}
          favorites={stars()}
          onFavorites={() => {
            setStars((v) => !v);
            reset();
          }}
          tools={
            <>
              <label class="relative inline-flex h-11 min-w-0 items-center gap-1 rounded-control px-1 hover:bg-white/5 has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-accent max-md:max-w-[30vw]">
                <span class="truncate" aria-hidden="true">
                  {views.find((view) => view.value === status())?.label ?? "All games"}
                </span>
                <ChevronDown size={15} class="shrink-0" aria-hidden="true" />
                <select
                  aria-label="Installation"
                  class="absolute inset-0 size-full cursor-pointer appearance-none opacity-0 [&_option]:bg-panel"
                  onChange={(event) => {
                    setSearch({ installation: event.currentTarget.value || undefined });
                    reset();
                  }}
                >
                  {views.map((view) => (
                    <option value={view.value} selected={status() === view.value}>
                      {view.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                class="icon-btn"
                title="Add game"
                aria-label="Add game"
                onClick={() => show("add")}
              >
                <Plus size={22} />
              </button>
            </>
          }
        />
        <div ref={scroll} class="scrollbar-thin min-h-0 flex-1 overflow-auto">
          <div class="mx-auto w-[min(1440px,100%-96px)] pb-32 max-md:w-[calc(100%-36px)]">
            <Show when={storageError()}>
              <p role="alert">Browser storage is unavailable. Enable site data to manage games.</p>
            </Show>
            <Show when={failed().length}>
              <p class="py-3 text-danger">
                Unavailable catalogs ({failed().join(", ")}). Reload to retry.
              </p>
            </Show>
            <Show when={!filtered().length}>
              <p class="py-16 text-center text-muted">
                {pending()
                  ? "Loading games…"
                  : "No games found. Change the filters or use + to add a game."}
              </p>
            </Show>
            <div class={GRID}>
              <For each={filtered().slice(0, limit())} keyed={(g) => g.id}>
                {(g) => (
                  <button
                    title={gameHoverText(g())}
                    class="group relative flex min-w-0 flex-col text-left hover:text-accent"
                    onClick={() => {
                      openGame(g().id);
                    }}
                  >
                    <GameArt
                      game={g()}
                      class="aspect-square w-full transition-[filter] group-hover:brightness-110"
                    />
                    <Show when={installed(g())}>
                      <span
                        class="absolute top-2 left-2 rounded bg-deep/90 p-1 text-accent"
                        role="img"
                        aria-label="Ready to play"
                        title="Ready to play"
                      >
                        <Check size={18} aria-hidden="true" />
                      </span>
                    </Show>
                    <span class="mt-2 line-clamp-2 font-semibold">{g().title}</span>
                    <span class="text-sm text-muted">{systemLabel(g().system)}</span>
                  </button>
                )}
              </For>
            </div>
            <div ref={sentinel} class="h-px" aria-hidden="true" />
          </div>
        </div>
      </div>
      <Show when={modal() === "add" || modal() === "edit"}>
        <Dialog title={editing() ? "Edit web game" : "Add game"} onClose={() => show("")}>
          <div class="mt-5 space-y-6">
            <Show when={!editing()}>
              <select
                class="field"
                aria-label="ROM system"
                value={importSystem()}
                onChange={(e) => setImportSystem(e.currentTarget.value)}
              >
                <option value="">Detect system by extension</option>
                {systems.map((s) => (
                  <option value={s.name}>
                    {systemLabel(s.name)} (.{s.extensions.join(", .")})
                  </option>
                ))}
              </select>
              {upload()}
            </Show>
            <form
              class="space-y-3 border-t border-line pt-5"
              onSubmit={(e) => {
                e.preventDefault();
                void addLink(e.currentTarget);
              }}
            >
              <Show when={!editing()}>
                <h3 class="font-semibold">Save a web game</h3>
              </Show>
              <input
                class="field"
                name="title"
                value={editing()?.title ?? ""}
                placeholder="Name"
                aria-label="Name"
                required
              />
              <input
                class="field"
                name="url"
                value={editing()?.url ?? ""}
                type="url"
                placeholder="https://…"
                aria-label="Game URL"
                required
              />
              <button class="btn btn-primary" disabled={!ready() || busy()}>
                {busy() ? "Saving…" : editing() ? "Save changes" : "Save link"}
              </button>
            </form>
            <p role="alert" class="text-danger whitespace-pre-line wrap-anywhere">
              {error()}
            </p>
          </div>
        </Dialog>
      </Show>
      <Show when={current()}>
        {(game) => (
          <>
            <GamePage game={game()} back={closeGame}>
              <div class="space-y-4">
                <div class="flex flex-wrap items-center gap-2">
                  <Show when={!installed(game())}>{upload(true)}</Show>
                  <Show when={installed(game())}>
                    <button
                      class="btn btn-primary min-h-11 min-w-32"
                      onClick={() => {
                        const url = secure(game().url);
                        if (url) {
                          openExternal(url);
                        } else if (
                          threadedCores.includes(
                            systems.find((s) => s.name === game().system)?.core ?? "",
                          )
                        ) {
                          openThreadedPlayer(game(), bios());
                        } else show("play");
                      }}
                    >
                      {game().url ? (
                        <ExternalLink size={18} aria-hidden="true" />
                      ) : (
                        <Play fill="currentColor" size={21} aria-hidden="true" />
                      )}
                      {game().url ? "Open in new tab" : "Play"}
                    </button>
                    <Show when={game().url}>
                      <button class="btn" onClick={() => show("edit")}>
                        Edit
                      </button>
                    </Show>
                    <button
                      class="btn"
                      disabled={busy()}
                      onClick={() => {
                        if (confirm("Remove this game and its favorite from this browser?"))
                          void save(game(), true);
                      }}
                    >
                      Remove
                    </button>
                  </Show>
                  <button
                    aria-label="Favorite"
                    aria-pressed={game().favorite ? "true" : "false"}
                    class="icon-btn"
                    disabled={!ready() || busy()}
                    onClick={() => void save({ ...game(), favorite: !game().favorite })}
                  >
                    <Star size={20} />
                  </button>
                </div>
                <Show when={game().url}>
                  <p class="text-sm text-muted">{game().url}</p>
                </Show>
                <Show when={game().file}>
                  <details class="text-sm text-muted">
                    <summary class="cursor-pointer hover:text-fg">ROM details and BIOS</summary>
                    <div class="mt-3 space-y-3">
                      <p>{game().file?.name}</p>
                      <label class="block text-sm text-muted">
                        Optional BIOS ZIP for this session
                        <input
                          class="field"
                          type="file"
                          accept=".zip"
                          onChange={(e) => setBios(e.currentTarget.files?.[0])}
                        />
                      </label>
                      <p class="text-sm text-muted">
                        Start this console online once to cache the emulator for offline play on
                        this device.
                      </p>
                    </div>
                  </details>
                </Show>
                <Show when={progress()}>
                  <p role="status">{progress()}</p>
                </Show>
                <p role="alert" class="text-danger whitespace-pre-line wrap-anywhere">
                  {error()}
                </p>
              </div>
            </GamePage>
            <Show when={modal() === "play"}>
              <GamePlayer bios={bios()} game={game()} onClose={() => show("")} />
            </Show>
          </>
        )}
      </Show>
    </div>
  );
}

function playerData(game: Entry, bios?: File) {
  const { id, file: stored, system } = game;
  const file = stored && "buffer" in stored ? new File([stored.buffer], stored.name) : stored;
  return { id, file, bios, core: systems.find((s) => s.name === system)?.core };
}

// Threaded cores need a top-level isolated document. COOP severs window.opener.
function openThreadedPlayer(game: Entry, bios?: File) {
  const token = crypto.randomUUID();
  const channel = new BroadcastChannel(token);
  const timer = setTimeout(() => channel.close(), 120000);
  channel.onmessage = (event) => {
    if (event.data === "ready") {
      channel.postMessage(playerData(game, bios));
      clearTimeout(timer);
      channel.close();
    }
  };
  window.open("/api/game-player#" + token, "_blank", "noopener");
}

function GamePlayer(props: { bios?: File; game: Entry; onClose: () => void }) {
  let dialog!: HTMLDialogElement;
  onSettled(() => {
    dialog.showModal();
  });
  return (
    <dialog
      ref={dialog}
      aria-label={props.game.title}
      onClose={() => props.onClose()}
      class="m-auto h-dvh max-h-none w-full max-w-none bg-black text-fg open:flex open:flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
    >
      <div class="flex shrink-0 items-center justify-between gap-2 bg-panel pl-4">
        <h2 class="truncate font-semibold">{props.game.title}</h2>
        <button
          type="button"
          class="icon-btn shrink-0"
          aria-label="Close game"
          onClick={() => dialog.close()}
        >
          <X size={20} />
        </button>
      </div>
      <iframe
        title="EmulatorJS"
        class="min-h-0 w-full flex-1"
        src="/api/game-player"
        allow="fullscreen; gamepad"
        onLoad={(event) => {
          const frame = event.currentTarget.contentWindow;
          frame?.postMessage(playerData(props.game, props.bios), location.origin);
          frame?.focus();
        }}
      />
    </dialog>
  );
}
