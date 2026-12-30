import { createFirmware } from "./firmware";
import { threadedCores } from "./systems";
import { useSearchParams, useLocation } from "@solidjs/router";
import { AppContext } from "../app/context";
import { asFilters, param, rememberedSearch, sameJson } from "../browse/address";
import { archivePlayer, webExtras, archiveGames, archiveSource, collections } from "./archive";
import { cleanFilters, select, fromRecord } from "../browse/fields";
import { installed, gameFields, matchesGame } from "./filters";
import {
  lazy,
  createEffect,
  useContext,
  createMemo,
  createSignal,
  For,
  onSettled,
  Show,
} from "solid-js";
import { webMetadata, storeGame, library, readGames, saved, setSaved, type Entry } from "./library";
import { del } from "idb-keyval";
import ExternalLink from "@lucide/solid/icons/external-link";
import X from "@lucide/solid/icons/x";
import Plus from "@lucide/solid/icons/plus";
import { PlayMenu } from "./PlayMenu";
import Play from "@lucide/solid/icons/play";
import Star from "@lucide/solid/icons/star";
import { ACTION_ICON } from "../title/parts";
import Pencil from "@lucide/solid/icons/pencil";
import Trash from "@lucide/solid/icons/trash";
import { Toolbar } from "../browse/Toolbar";
import { CARD_SUBTITLE, CARD_TITLE, GRID, POSTER, ReadyBadge } from "../browse/TitleCard";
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

const FilterDialog = lazy(() => import("../browse/FilterDialog"));
const pageSize = 60;
const catalogSystems = systems.filter((s) => s.catalog);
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
  type View = "" | "filters" | "add" | "edit" | "play";
  const [modal, setModal] = createSignal<View>("");
  const selected = () => param(search, "game");
  function openGame(id: string) {
    show("");
    if (selected() !== id) setSearch({ game: id }, { replace: !!selected() });
  }
  function closeGame() {
    show("");
    setSearch({ game: undefined, tab: undefined }, { replace: true });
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
  const [playing, setPlaying] = createSignal<Entry>();
  function play(game: Entry, tab?: Window) {
    if (threadedCores.includes(systems.find((s) => s.name === game.system)?.core ?? "")) {
      openThreadedPlayer(game, firmware.state().file, tab);
    } else {
      setPlaying(game);
      show("play");
    }
  }
  function show(view: View) {
    if (view !== "play") setPlaying(undefined);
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
  const subscribed = createMemo(() => {
    const localUrls = new Set(Array.from(saved().values(), (g) => g.url).filter(Boolean));
    const entries = new Map<string, Entry>();
    for (const game of app.settings.providerList()?.games ?? []) {
      if (saved().has(game.id) || ("url" in game && localUrls.has(game.url))) continue;
      entries.set(game.id, game);
    }
    return entries;
  });
  const all = createMemo(() => {
    const games = new Map<string, Entry>(catalog());
    for (const [id, entry] of [...subscribed(), ...saved()]) {
      const match = catalog().get(id);
      games.set(id, match && match.system === entry.system ? { ...entry, ...match } : entry);
    }
    return games;
  });
  const [web, setWeb] = createSignal<Game[]>([]);
  const [webPending, setWebPending] = createSignal(false);
  const [webFailed, setWebFailed] = createSignal<string[]>([]);
  const [retry, setRetry] = createSignal(0);
  createEffect(
    () => (platform() === "Web" ? retry() : undefined),
    (attempt) => {
      if (attempt === undefined) return;
      const controller = new AbortController();
      const { signal } = controller;
      setWebPending(true);
      setWebFailed([]);
      const load = async (source: keyof typeof collections) => {
        try {
          return await archiveGames(source, signal);
        } catch {
          if (!signal.aborted) setWebFailed((old) => [...old, collections[source]]);
          return [];
        }
      };
      void Promise.all([load("internetarcade"), load("softwarelibrary_msdos_games")]).then(
        (results) => {
          if (signal.aborted) return;
          setWeb(results.flat());
          setWebPending(false);
        },
      );
      return () => controller.abort();
    },
  );
  const webCatalog = createMemo(() =>
    webExtras(web(), [...saved().values(), ...subscribed().values()]),
  );
  const standardFields = gameFields(() => all().values());
  const webFields = [
    select(
      "webSource",
      "Source",
      fromRecord({ library: "Library", ...collections }),
      "All sources",
    ),
  ];
  const fields = () => (platform() === "Web" ? webFields : standardFields);
  const filters = createMemo(() => cleanFilters(asFilters(search), fields()), { equals: sameJson });
  const current = (): Entry | undefined =>
    all().get(selected()) ?? (platform() === "Web" ? webCatalog().get(selected()) : undefined);
  const firmware = createFirmware(() => current()?.system);
  const sorted = createMemo(() =>
    Array.from(all().values()).sort(
      (a, b) => Number(installed(b)) - Number(installed(a)) || a.title.localeCompare(b.title),
    ),
  );
  const filtered = createMemo(() => {
    const term = query().toLowerCase();
    const list = sorted();
    const active = filters();
    const system = platform();
    const games = system === "Web" && !stars() ? list.concat([...webCatalog().values()]) : list;
    return games.filter(
      (g) =>
        (!system || system === g.system) &&
        (!active.webSource || active.webSource === (archiveSource(g) ?? "library")) &&
        matchesGame(g, active) &&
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
      const keep = !remove && ((installed(entry) && !archiveSource(entry)) || entry.favorite);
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
  const editing = () =>
    modal() === "edit" && !subscribed().has(selected()) ? current() : undefined;
  function importFiles(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = "";
    void install(files);
  }
  let romInput!: HTMLInputElement;
  return (
    <div class="absolute inset-0 flex flex-col">
      <div class="contents" inert={!!current()}>
        <Toolbar
          scroller={() => scroll}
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
                  setSearch({
                    system: e.currentTarget.value || undefined,
                    webSource: undefined,
                    ...(e.currentTarget.value === "Web"
                      ? { installation: undefined, region: undefined, language: undefined }
                      : {}),
                  });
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
          filtersActive={Object.keys(filters()).length > 0}
          onFilters={() => show("filters")}
          tools={
            <button
              class="icon-btn"
              title="Add game"
              aria-label="Add game"
              onClick={() => show("add")}
            >
              <Plus size={22} />
            </button>
          }
        />
        <div
          ref={scroll}
          class="scrollbar-thin min-h-0 flex-1 overflow-auto max-md:scroll-pt-(--toolbar-height) max-md:pt-(--toolbar-height)"
        >
          <div class="mx-auto w-[min(1440px,100%-96px)] pb-32 max-md:w-[calc(100%-36px)]">
            <Show when={platform() === "Web" && !stars() && webFailed().length}>
              <p class="py-3 text-danger">
                Unavailable catalogs ({webFailed().join(", ")}).{" "}
                <button class="text-accent hover:underline" onClick={() => setRetry((n) => n + 1)}>
                  Retry
                </button>
              </p>
            </Show>
            <Show when={storageError()}>
              <p role="alert">Browser storage is unavailable. Enable site data to manage games.</p>
            </Show>
            <Show when={platform() !== "Web" && failed().length}>
              <p class="py-3 text-danger">
                Unavailable catalogs ({failed().join(", ")}). Reload to retry.
              </p>
            </Show>
            <Show when={!filtered().length}>
              <p class="py-16 text-center text-muted">
                {(platform() === "Web" ? webPending() && !stars() : pending())
                  ? "Loading games…"
                  : "No games found. Change the filters or use + to add a game."}
              </p>
            </Show>
            <div class={GRID}>
              <For each={filtered().slice(0, limit())} keyed={(g) => g.id}>
                {(g) => (
                  <button
                    title={gameHoverText(g())}
                    class="group relative block min-w-0 text-left"
                    onClick={() => {
                      openGame(g().id);
                    }}
                  >
                    <GameArt game={g()} class={POSTER} />
                    <Show when={installed(g())}>
                      <ReadyBadge label="Ready to play" />
                    </Show>
                    <span class={CARD_TITLE}>{g().title}</span>
                    <small class={CARD_SUBTITLE}>
                      {archiveSource(g())
                        ? collections[archiveSource(g())!]
                        : systemLabel(g().system)}
                    </small>
                  </button>
                )}
              </For>
            </div>
            <div ref={sentinel} class="h-px" aria-hidden="true" />
          </div>
        </div>
      </div>
      <Show when={modal() === "filters"}>
        <FilterDialog
          fields={fields()}
          values={filters()}
          onApply={(values) => {
            setSearch(values);
            reset();
          }}
          onClose={() => show("")}
        />
      </Show>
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
              <label class="block space-y-2">
                <span class="font-semibold">Add ROMs</span>
                <input
                  type="file"
                  multiple
                  class="field file:mr-3 file:text-accent"
                  disabled={!ready() || busy()}
                  onChange={(e) => importFiles(e.currentTarget)}
                />
                <span class="block text-sm text-muted">
                  Choose files up to 1 GiB each. Select a system for shared formats like .bin, .iso
                  and .zip. Each checksum identifies a game. Files stay in this browser and clearing
                  site data removes them.
                </span>
                <span class="block text-sm text-accent" role="status">
                  {progress() || report()}
                </span>
              </label>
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
            <GamePage
              firmware={firmware}
              game={game()}
              back={closeGame}
              favorite={
                <button
                  title={
                    subscribed().has(game().id)
                      ? game().favorite
                        ? "From subscribed list"
                        : "Save a local favorite"
                      : "Favorite"
                  }
                  aria-label="Favorite"
                  aria-pressed={game().favorite ? "true" : "false"}
                  class={["icon-btn", ACTION_ICON]}
                  disabled={
                    !ready() || busy() || (subscribed().has(game().id) && !!game().favorite)
                  }
                  onClick={() => void save({ ...game(), favorite: !game().favorite })}
                >
                  <Star size={20} fill={game().favorite ? "currentColor" : "none"} />
                </button>
              }
              actions={(igdb, year) => (
                <>
                  <Show
                    when={!game().url}
                    fallback={
                      <button
                        class="btn btn-primary min-h-10"
                        title={archivePlayer(game()) ? "Play in Lurkle" : "Play in a new tab"}
                        onClick={() => {
                          if (archivePlayer(game())) return play(game());
                          const url = secure(game().url);
                          if (url) openExternal(url);
                        }}
                      >
                        <Play size={21} />
                        Play
                      </button>
                    }
                  >
                    <input
                      hidden
                      ref={romInput}
                      type="file"
                      onChange={(e) => importFiles(e.currentTarget)}
                    />
                    <PlayMenu
                      igdb={igdb()}
                      year={year()}
                      game={game()}
                      pending={firmware.state().pending}
                      play={play}
                      addRom={() => romInput.click()}
                      canImport={ready() && !busy()}
                    />
                  </Show>
                  <Show
                    when={
                      installed(game()) && !archiveSource(game()) && !subscribed().has(game().id)
                    }
                  >
                    <Show when={game().url}>
                      <button
                        class={["icon-btn", ACTION_ICON]}
                        aria-label="Edit"
                        title="Edit"
                        onClick={() => show("edit")}
                      >
                        <Pencil size={18} />
                      </button>
                    </Show>
                    <button
                      class={["icon-btn", ACTION_ICON]}
                      title="Remove"
                      aria-label="Remove"
                      disabled={busy()}
                      onClick={() => {
                        if (confirm("Remove this game and its favorite from this browser?"))
                          void save(game(), true);
                      }}
                    >
                      <Trash size={18} />
                    </button>
                  </Show>
                </>
              )}
            >
              <Show when={game().url}>
                <p class="text-sm text-muted">{game().url}</p>
              </Show>
              <Show when={firmware.state().error}>
                {(message) => (
                  <p class="text-danger" role="alert">
                    {message()}
                  </p>
                )}
              </Show>
              <Show when={progress()}>
                <p role="status">{progress()}</p>
              </Show>
              <Show when={error()}>
                <p role="alert" class="text-danger whitespace-pre-line wrap-anywhere">
                  {error()}
                </p>
              </Show>
            </GamePage>
            <Show when={modal() === "play"}>
              <GamePlayer
                bios={firmware.state().file}
                game={playing() ?? game()}
                onClose={() => show("")}
              />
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
function openThreadedPlayer(game: Entry, bios?: File, tab?: Window) {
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
  const url = "/api/game-player#" + token;
  if (tab) tab.location.replace(new URL(url, location.origin).href);
  else window.open(url, "_blank", "noopener");
}

function GamePlayer(props: { bios?: File; game: Entry; onClose: () => void }) {
  const embed = () => archivePlayer(props.game);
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
        <h2 class="flex-1 truncate font-semibold">{props.game.title}</h2>
        <Show when={embed()}>
          <a
            class="icon-btn shrink-0"
            href={props.game.url}
            target="_blank"
            rel="noopener noreferrer"
            title="Open on Internet Archive"
            aria-label="Open on Internet Archive"
          >
            <ExternalLink size={18} />
          </a>
        </Show>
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
        title={embed() ? "Internet Archive player" : "EmulatorJS"}
        class="min-h-0 w-full flex-1"
        src={embed() ?? "/api/game-player"}
        allow="fullscreen; gamepad; autoplay"
        onLoad={(event) => {
          const frame = event.currentTarget.contentWindow;
          if (!embed()) frame?.postMessage(playerData(props.game, props.bios), location.origin);
          frame?.focus();
        }}
      />
    </dialog>
  );
}
