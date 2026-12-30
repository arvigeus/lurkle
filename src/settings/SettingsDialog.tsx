import { systems } from "../games/systems";
import { readGames, restoreGames } from "../games/library";
// Settings: keys, music playlist, providers, backup. Changes apply when saved.
import {
  createMemo,
  createSignal,
  For,
  onCleanup,
  onSettled,
  Show,
  untrack,
  useContext,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import Download from "@lucide/solid/icons/download";
import ExternalLink from "@lucide/solid/icons/external-link";
import Info from "@lucide/solid/icons/info";
import MonitorDown from "@lucide/solid/icons/monitor-down";
import Pencil from "@lucide/solid/icons/pencil";
import Plus from "@lucide/solid/icons/plus";
import RefreshCw from "@lucide/solid/icons/refresh-cw";
import Trash from "@lucide/solid/icons/trash";
import Upload from "@lucide/solid/icons/upload";
import { AppContext, type SettingsRequest } from "../app/context";
import { download } from "../lib/download";
import { describeError } from "../lib/http";
import { count } from "../lib/text";

import { loadProviderList, refreshProviderList, type ProviderList } from "../providers/list";
import {
  validProvider,
  isRomM,
  supportsMode,
  MODE_LABEL,
  PROVIDER_MODES,
  PROVIDER_SPACE_LABEL,
  PROVIDER_SPACES,
  sameProvider,
  type Provider,
  type ProviderMode,
  type ProviderSpace,
} from "../providers/provider";
import { canInstall, install } from "../pwa/install";
import { clearAll, EMPTY, saveAll } from "../storage";
import { Dialog } from "../ui/Dialog";

import { encodeBackup, readBackup, SECTION_LABEL, SECTIONS, type BackupSection } from "./backup";
import { playlistId, SERVICES, type Keys } from "./services";

export default function SettingsDialog(props: { request: SettingsRequest }) {
  const app = useContext(AppContext);
  const saved = app.settings;
  // The draft starts from what is saved when the dialog opens; later saves don't reset it.
  const start = untrack(() => ({
    keys: saved.keys(),
    settings: saved.settings(),
    own: saved.ownProviders(),
    list: saved.providerList(),
  }));
  const [keys, setKeys] = createSignal<Keys>({ ...start.keys });
  const [playlist, setPlaylist] = createSignal(start.settings.playlist);
  const [providers, setProviders] = createSignal<Provider[]>([...start.own]);
  const [address, setAddress] = createSignal(start.list?.url ?? "");
  const listChanged = () => address().trim() !== (saved.providerList()?.url ?? "");
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  const [problem, setProblem] = createSignal("");
  const [busy, setBusy] = createSignal<"save" | "refresh">();
  const [exporting, setExporting] = createSignal(false);
  let dialogBody!: HTMLDivElement;

  const changed = createMemo(
    () =>
      listChanged() ||
      JSON.stringify([keys(), playlist(), providers()]) !==
        JSON.stringify([saved.keys(), saved.settings().playlist, saved.ownProviders()]),
  );
  const close = () => dialogBody.closest("dialog")?.close();

  async function refresh() {
    if (busy()) return;
    setBusy("refresh");
    setProblem("");
    try {
      const providerList = await loadProviderList(address(), controller.signal);
      if (controller.signal.aborted) return;
      await saved.save({ providerList });
      setAddress(providerList.url);
    } catch (error) {
      setProblem(describeError(error, "Couldn’t refresh the provider list."));
    } finally {
      setBusy(undefined);
    }
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (busy()) return;
    const typed = playlist().trim();
    const id = typed ? playlistId(typed) : "";
    if (typed && !id)
      return setProblem("The music playlist must be a YouTube Music playlist ID or link.");
    const cleanKeys = Object.fromEntries(
      Object.entries(keys()).flatMap(([key, value]) =>
        value?.trim() ? [[key, value.trim()]] : [],
      ),
    );
    if (!!cleanKeys.igdbClientId !== !!cleanKeys.igdbClientSecret)
      return setProblem("Enter both the IGDB client ID and secret, or clear both.");
    setBusy("save");
    setProblem("");
    try {
      const subscription = listChanged()
        ? {
            providerList: address().trim()
              ? await loadProviderList(address(), controller.signal)
              : null,
          }
        : {};
      if (controller.signal.aborted) return;
      await saved.save({
        settings: { ...saved.settings(), keys: cleanKeys, playlist: id },
        providers: providers(),
        ...subscription,
      });
      close();
    } catch (error) {
      setProblem(
        describeError(error, "Couldn’t save. Browser storage may be full or unavailable."),
      );
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <Dialog title="Settings" onClose={() => app.closeSettings()} class="w-[min(760px,95vw)]">
      <div ref={dialogBody}>
        <form
          id="settings"
          onSubmit={save}
          onInput={() => setProblem("")}
          class="grid pt-3"
          inert={!!busy()}
        >
          <Section
            title="Services"
            help="Keys unlock more catalogs and scores. Ambient sends your Freesound key directly to Freesound for searches. Keys are saved unencrypted in this browser. The Lurkle Worker forwards IGDB credentials to Twitch and the MyAnimeList client ID to MyAnimeList. Like anything a web page keeps, a script running on this page could read them. Use Export to choose which saved sections to back up, including playback providers. Import replaces only the sections in the file."
            tools={
              <BackupButtons
                onExport={() => setExporting(true)}
                changed={changed()}
                onRestored={close}
                onError={setProblem}
              />
            }
          >
            <div class="grid grid-cols-4 gap-3 max-md:grid-cols-2">
              <For each={SERVICES}>
                {(service) => (
                  <label class={LABEL}>
                    <span class="flex items-center gap-1.5">
                      {service.name}
                      <a
                        href={service.page}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-muted hover:text-accent"
                        aria-label={"Get a " + service.name + " key"}
                        title="Get a key"
                      >
                        <ExternalLink size={14} />
                      </a>
                    </span>
                    <input
                      class="field"
                      type="password"
                      autocomplete="off"
                      spellcheck={false}
                      placeholder={service.hint}
                      value={keys()[service.key] ?? ""}
                      onInput={(event) =>
                        setKeys({ ...keys(), [service.key]: event.currentTarget.value })
                      }
                    />
                  </label>
                )}
              </For>
              <label class={LABEL} title="A YouTube Music playlist in place of the chart">
                Music playlist
                <input
                  class="field"
                  placeholder="YouTube link"
                  value={playlist()}
                  onInput={(event) => setPlaylist(event.currentTarget.value)}
                />
              </label>
            </div>
          </Section>

          <hr class="my-5 border-white/8" />

          <Section
            title="Playback providers"
            help="A provider is an address template that says where a title can be watched, read or played. Lurkle ships none. An HTTPS list can include providers, games, title links and favorites, including concerts. Lurkle checks hourly and keeps the last working copy. Edit shared entries in the list. Local entries stay in your backup. Refresh saves the URL immediately. To unsubscribe, clear the URL and save."
          >
            <ProviderListEditor
              list={saved.providerList()}
              address={address()}
              onChange={setAddress}
              refreshing={busy() === "refresh"}
              onRefresh={() => void refresh()}
            />
            <ProviderEditor
              providers={providers()}
              onChange={setProviders}
              start={props.request.newProvider}
            />
            <details class="text-sm text-[#babcc4]">
              <summary>URL templates</summary>
              <p class="mt-2 leading-relaxed">
                An address such as{" "}
                <code class="text-fg">https://example.org/watch/{"{imdbId}"}</code>. Placeholders:{" "}
                <code class="text-fg">
                  {
                    "{title} {id} {imdbId} {tmdbId} {malId} {anilistId} {season} {episode} {isbn} {archiveId} {gutenbergId} {standardEbooksId} {artist}"
                  }
                </code>
                , and <code class="text-fg">{"{kind:movie|tv}"}</code> for a word that differs
                between movies and series. Use <code>{"{isbn|title}"}</code> to try the ISBN first
                and fall back to the title. Addresses of media files play in Lurkle.
              </p>
            </details>
          </Section>

          <Show when={canInstall()}>
            <div class="mt-[18px] flex justify-center border-t border-white/8 pt-4">
              <button type="button" class="btn" onClick={() => void install()}>
                <MonitorDown size={16} />
                Install
              </button>
            </div>
          </Show>

          {/* Covers the dialog's bottom padding too, or the form shows below it. */}
          <div class="sticky -bottom-6 -mx-6 mt-4 -mb-6 grid gap-2 border-t border-line bg-panel px-6 pt-3 pb-9 max-sm:-mx-4 max-sm:px-4">
            <Show when={problem()}>
              <p role="alert" class="text-sm text-danger">
                {problem()}
              </p>
            </Show>
            <div class="flex items-center gap-2">
              <ClearButton onCleared={close} />
              <span class="flex-1 text-right text-sm text-muted">
                {changed() ? "Unsaved changes" : ""}
              </span>
              <button type="submit" class="btn btn-primary" disabled={!!busy() || !changed()}>
                {busy() === "save" ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </form>
        <Show when={exporting()}>
          <ExportDialog onClose={() => setExporting(false)} />
        </Show>
      </div>
    </Dialog>
  );
}

const LABEL = "flex min-w-0 flex-col justify-end gap-1.5 text-sm text-[#babcc4]";
const SEGMENT =
  "flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-semibold text-fg hover:bg-white/8";

function Section(props: {
  title: string;
  /** Shown under the heading after a press on the info button. */
  help: string;
  tools?: JSX.Element;
  children: JSX.Element;
}) {
  const [open, setOpen] = createSignal(false);
  return (
    <section class="grid gap-3">
      <div class="flex min-h-9 items-center gap-1">
        <h3 class="font-bold">{props.title}</h3>
        <button
          type="button"
          class="icon-btn size-8 text-muted"
          aria-expanded={open() ? "true" : "false"}
          aria-label={"About " + props.title.toLowerCase()}
          onClick={() => setOpen(!open())}
        >
          <Info size={16} />
        </button>
        <div class="ml-auto flex empty:hidden overflow-hidden rounded-[10px] border border-edge *:not-first:border-l *:not-first:border-edge">
          {props.tools}
        </div>
      </div>
      <Show when={open()}>
        <p class="text-sm text-[#babcc4]">{props.help}</p>
      </Show>
      {props.children}
    </section>
  );
}

const EMPTY_FORM = (space: ProviderSpace = "movies"): Provider => ({
  space,
  name: "",
  mode: "link",
  url: "",
});

function ProviderEditor(props: {
  providers: Provider[];
  onChange: (providers: Provider[]) => void;
  start?: ProviderSpace;
}) {
  const start = untrack(() => props.start);
  const [form, setForm] = createSignal<Provider>(EMPTY_FORM(start));
  /** Index of the provider being edited, or -1 for a new one. */
  const [editing, setEditing] = createSignal(-1);
  const [problem, setProblem] = createSignal("");
  // The form opens for a provider asked for from a title page, or on request.
  const [adding, setAdding] = createSignal(!!start);
  let nameInput: HTMLInputElement | undefined;

  onSettled(() => {
    if (!start) return;
    nameInput?.scrollIntoView({ block: "center" });
    nameInput?.focus();
  });

  function submit() {
    const p = { ...form(), name: form().name.trim(), url: form().url.trim() };
    if (p.mode !== "embed") delete p.sandbox;
    if (p.space !== "games" || !p.platforms?.length) delete p.platforms;
    if (!p.name) return setProblem("Give the provider a name.");
    if (!validProvider(p))
      return setProblem(
        p.space === "games"
          ? "Check the HTTPS address and supported game placeholders."
          : "The address must be an HTTPS URL. Placeholders: {title} {id} {imdbId} {tmdbId} {malId} {anilistId} {season} {episode} {isbn} {archiveId} {gutenbergId} {standardEbooksId} {artist}.",
      );
    const others = props.providers.filter((_, i) => i !== editing());
    if (others.some((x) => sameProvider(x, p)))
      return setProblem("This provider is already in the list.");
    const next = [...props.providers];
    if (editing() >= 0) next[editing()] = p;
    else next.push(p);
    props.onChange(next);
    setForm(EMPTY_FORM(p.space));
    setEditing(-1);
    setAdding(false);
  }

  return (
    <div class="grid gap-4">
      <Show when={props.providers.length}>
        <ul class="grid gap-1">
          <For each={props.providers}>
            {(p, index) => (
              <li class="flex items-center gap-2 rounded-lg px-3 py-2 odd:bg-white/3">
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-semibold">{p.name}</span>
                  <small class="block truncate text-muted">
                    {PROVIDER_SPACE_LABEL[p.space]} · {MODE_LABEL[p.mode]}
                    {p.platforms && " · " + p.platforms.join(", ")}
                    {p.mode === "embed" && p.sandbox === false ? " (sandbox off)" : ""} · {p.url}
                  </small>
                </span>
                <button
                  type="button"
                  class="icon-btn"
                  aria-label={"Edit " + p.name}
                  onClick={() => {
                    setForm({ ...p });
                    setEditing(index());
                    setAdding(true);
                    queueMicrotask(() => nameInput?.focus());
                  }}
                >
                  <Pencil size={16} />
                </button>
                <button
                  type="button"
                  class="icon-btn"
                  aria-label={"Remove " + p.name}
                  onClick={() => props.onChange(props.providers.filter((_, i) => i !== index()))}
                >
                  <Trash size={16} />
                </button>
              </li>
            )}
          </For>
        </ul>
      </Show>

      <Show
        when={adding()}
        fallback={
          <button
            type="button"
            class="btn w-fit bg-white/5 text-accent"
            onClick={() => {
              setAdding(true);
              queueMicrotask(() => nameInput?.focus());
            }}
          >
            <Plus size={16} />
            Add provider
          </button>
        }
      >
        <fieldset
          class="grid gap-3 rounded-xl border border-[#36373c] p-3"
          onInput={() => setProblem("")}
        >
          <legend class="px-1 text-sm text-muted">
            {editing() >= 0 ? "Edit provider" : "Add a provider"}
          </legend>
          <div class="grid grid-cols-[1fr_1fr_2fr] gap-3 max-sm:grid-cols-1">
            <label class={LABEL}>
              Space
              <select
                class="field"
                onChange={(e) => {
                  const space = spaceOf(e.currentTarget.value);
                  setForm({
                    ...form(),
                    space,
                    mode: supportsMode(space, form().mode) ? form().mode : "link",
                  });
                }}
              >
                <For each={PROVIDER_SPACES}>
                  {(space) => (
                    <option value={space} selected={space === form().space}>
                      {PROVIDER_SPACE_LABEL[space]}
                    </option>
                  )}
                </For>
              </select>
            </label>
            <label class={LABEL}>
              Mode
              <select
                class="field"
                onChange={(e) => setForm({ ...form(), mode: modeOf(e.currentTarget.value) })}
              >
                <For each={PROVIDER_MODES.filter((mode) => supportsMode(form().space, mode))}>
                  {(mode) => (
                    <option value={mode} selected={form().mode === mode}>
                      {MODE_LABEL[mode]}
                    </option>
                  )}
                </For>
              </select>
            </label>
            <label class={LABEL}>
              Name
              <input
                ref={nameInput}
                class="field"
                maxlength="60"
                value={form().name}
                onInput={(e) => setForm({ ...form(), name: e.currentTarget.value })}
              />
            </label>
          </div>
          <Show when={form().space === "games"}>
            <details class="text-sm">
              <summary class="cursor-pointer">
                Platforms · {form().platforms?.join(", ") || "All systems"}
              </summary>
              <div class="mt-2 flex items-center justify-between text-muted">
                Leave all unchecked for every system.
                <button
                  type="button"
                  class="text-accent"
                  onClick={() => setForm({ ...form(), platforms: undefined })}
                >
                  Clear
                </button>
              </div>
              <div class="mt-2 grid max-h-48 gap-2 overflow-auto sm:grid-cols-2">
                <For each={systems}>
                  {(system) => (
                    <label class="flex items-center gap-2">
                      <input
                        type="checkbox"
                        class="accent-accent"
                        checked={form().platforms?.includes(system.name) ?? false}
                        onChange={(e) => {
                          const current = form().platforms ?? [];
                          setForm({
                            ...form(),
                            platforms: e.currentTarget.checked
                              ? [...current, system.name]
                              : current.filter((name) => name !== system.name),
                          });
                        }}
                      />
                      {system.name}
                    </label>
                  )}
                </For>
              </div>
            </details>
          </Show>
          <Show when={form().mode === "embed"}>
            <label class="flex cursor-pointer items-start gap-2 text-sm">
              <input
                type="checkbox"
                class="mt-0.5 size-4 shrink-0 accent-accent"
                checked={form().sandbox !== false}
                onChange={(e) => setForm({ ...form(), sandbox: e.currentTarget.checked })}
              />
              <span>
                Sandbox player
                <span class="block text-muted">
                  Only turn this off for trusted sites. They may open popups or navigate away from
                  Lurkle.
                </span>
              </span>
            </label>
          </Show>
          <label class={LABEL}>
            {isRomM(form().mode) ? "RomM server URL" : "Address template"}
            <input
              class="field"
              placeholder={
                isRomM(form().mode)
                  ? "https://romm.example.org"
                  : form().space === "games"
                    ? "https://example.org/play/{sha1}"
                    : "https://example.org/title/{imdbId}"
              }
              spellcheck={false}
              value={form().url}
              onInput={(e) => setForm({ ...form(), url: e.currentTarget.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submit();
                }
              }}
            />
          </label>
          <Show when={form().space === "games"}>
            <p class="text-sm text-muted">
              {isRomM(form().mode)
                ? "Sign in to RomM in this browser. Allow credentialed CORS for Lurkle. RomM opens its player in a new tab. RomM in Lurkle downloads the game for EmulatorJS."
                : "Use {sha1} or {id}, {crc32}, {system}, {core}, {year}, {title}, {cleanTitle}, {slug}, {igdbSlug}, {serial}, {region} or {language}. Use {igdbSlug|slug} to fall back to the local title. Direct ROM requires CORS and plays in EmulatorJS."}
            </p>
          </Show>
          <Show when={problem()}>
            <p role="alert" class="text-sm text-danger">
              {problem()}
            </p>
          </Show>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn btn-primary" onClick={submit}>
              {editing() >= 0 ? "Update" : "Add"}
            </button>
            <button
              type="button"
              class="btn"
              onClick={() => {
                setEditing(-1);
                setForm(EMPTY_FORM(form().space));
                setAdding(false);
                setProblem("");
              }}
            >
              Cancel
            </button>
          </div>
        </fieldset>
      </Show>
    </div>
  );
}

const spaceOf = (value: string): ProviderSpace =>
  PROVIDER_SPACES.find((s) => s === value) ?? "movies";
const modeOf = (value: string): ProviderMode =>
  PROVIDER_MODES.find((mode) => mode === value) ?? "link";

function ProviderListEditor(props: {
  list: ProviderList | null;
  address: string;
  onChange: (address: string) => void;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  function summary(list: ProviderList) {
    const favorites = list.favorites ?? [];
    const concerts = favorites.filter((item) => item.kind === "concert").length;
    return [
      count(list.providers.length, "provider"),
      count(list.games?.length ?? 0, "game"),
      count(list.periodicals?.length ?? 0, "periodical"),
      count(list.links?.length ?? 0, "title link"),
      count(concerts, "concert"),
      count(favorites.length - concerts, "favorite"),
    ]
      .filter((value) => !value.startsWith("0 "))
      .join(" · ");
  }
  const when = (time: number) => new Date(time).toLocaleString();
  return (
    <div class="grid gap-1.5">
      <label class="text-sm text-[#babcc4]" for="provider-list">
        Provider list URL
      </label>
      <div class="flex gap-2">
        <input
          id="provider-list"
          class="field min-w-0 flex-1"
          type="url"
          placeholder="https://…/providers.json"
          value={props.address}
          onInput={(e) => props.onChange(e.currentTarget.value)}
        />
        <button
          type="button"
          class="icon-btn"
          title="Refresh and save provider list"
          aria-label="Refresh provider list"
          aria-busy={props.refreshing ? "true" : "false"}
          disabled={props.refreshing || !props.address.trim()}
          onClick={props.onRefresh}
        >
          <RefreshCw size={18} class={props.refreshing ? "animate-spin" : undefined} />
        </button>
      </div>
      <Show when={props.address.trim() === props.list?.url && props.list}>
        {(list) => (
          <p class="text-sm text-muted">
            {list().updated
              ? summary(list()) + ", last refreshed " + when(list().updated) + "."
              : "Provider list not yet loaded."}
            <Show when={list().error}> Last check failed: {list().error}</Show>
          </p>
        )}
      </Show>
    </div>
  );
}

function ExportDialog(props: { onClose: () => void }) {
  const app = useContext(AppContext);
  const [selected, setSelected] = createSignal<readonly BackupSection[]>(SECTIONS);
  let body!: HTMLDivElement;
  const close = () => body.closest("dialog")?.close();
  const [exporting, setExporting] = createSignal(false);
  async function exportFile() {
    const sections = selected();
    setExporting(true);
    try {
      const games = sections.includes("games") ? await readGames() : undefined;
      const text = encodeBackup(
        {
          settings: app.settings.settings(),
          providers: app.settings.ownProviders(),
          providerList: app.settings.providerList(),
          favorites: app.favorites.own(),
          links: app.links.all(),
          games,
        },
        sections,
      );
      download("lurkle-backup.json", text, "application/json");
      close();
    } catch {
      app.notify("Couldn’t export the backup. Check browser storage and try again.");
    } finally {
      setExporting(false);
    }
  }
  return (
    <Dialog title="Export backup" onClose={props.onClose}>
      <div ref={body} class="grid gap-4 pt-2">
        <fieldset>
          <legend class="mb-2 text-sm text-muted">Choose which saved sections to include.</legend>
          <For each={SECTIONS}>
            {(key) => (
              <label class="flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2 hover:bg-white/5">
                <input
                  type="checkbox"
                  class="size-4 accent-accent"
                  checked={selected().includes(key)}
                  onChange={(e) =>
                    setSelected(
                      e.currentTarget.checked
                        ? [...selected(), key]
                        : selected().filter((k) => k !== key),
                    )
                  }
                />
                {SECTION_LABEL[key]}
              </label>
            )}
          </For>
        </fieldset>
        <Show
          when={selected().some(
            (key) => key === "keys" || key === "providers" || key === "providerListUrl",
          )}
        >
          <p class="text-sm text-muted">
            The file is unencrypted. Keep API keys and private provider URLs safe.
          </p>
        </Show>
        <div class="flex justify-end gap-2">
          <button class="btn" type="button" onClick={close}>
            Cancel
          </button>
          <button
            class="btn btn-primary"
            type="button"
            disabled={!selected().length || exporting()}
            onClick={exportFile}
          >
            <Upload size={15} />
            Export
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function BackupButtons(props: {
  onExport: () => void;
  changed: boolean;
  onRestored: () => void;
  onError: (message: string) => void;
}) {
  const app = useContext(AppContext);
  let fileInput!: HTMLInputElement;
  async function restore(file: File | undefined) {
    if (!file) return;
    try {
      const text = await file.text();
      const { sections, changes } = readBackup(text, {
        settings: app.settings.settings(),
        providerList: app.settings.providerList(),
      });
      const subscription = changes.providerList;
      const summary = sections.map((key) => {
        if (key === "providerListUrl")
          return (
            "Provider list URL — " +
            (subscription
              ? new URL(subscription.url).origin
              : subscription === null
                ? "remove subscription"
                : "unchanged")
          );
        if (key === "playlist")
          return changes.settings?.playlist ? SECTION_LABEL[key] : "Music playlist (clear)";
        const size =
          key === "keys"
            ? Object.keys(changes.settings?.keys ?? {}).length
            : key === "ambientPins"
              ? changes.settings?.ambientPins?.length
              : changes[key]?.length;
        return SECTION_LABEL[key] + " (" + (size || "clear") + ")";
      });
      const warning = props.changed ? "\n\nUnsaved settings edits will be discarded." : "";
      if (!confirm("Replace these saved sections?\n\n" + summary.join("\n") + warning)) return;
      const { games, ...other } = changes;
      if (games) await restoreGames(games);
      if (Object.keys(other).length) await saveAll(other);
      app.settings.reset(changes);
      if (changes.favorites) app.favorites.reset(changes.favorites);
      if (changes.links) app.links.reset(changes.links);
      app.notify("Backup restored.");
      props.onRestored();
      if (subscription) {
        const refreshed = await refreshProviderList(subscription);
        await app.settings
          .updateList(subscription, refreshed)
          .catch(() => app.notify("Couldn’t save the refreshed provider list."));
        if (refreshed.error)
          app.notify("Subscription restored. Couldn’t load the provider list yet.");
      }
    } catch (error) {
      props.onError(describeError(error, "Couldn’t restore the backup."));
    } finally {
      fileInput.value = "";
    }
  }
  return (
    <>
      <button
        type="button"
        class={SEGMENT}
        aria-label="Import a backup"
        title="Import selected sections from a backup"
        onClick={() => fileInput.click()}
      >
        <Download size={15} />
        Import
      </button>
      <button
        type="button"
        class={SEGMENT}
        title="Choose sections to export"
        onClick={() => props.onExport()}
      >
        <Upload size={15} /> Export
      </button>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => void restore(e.currentTarget.files?.[0])}
      />
    </>
  );
}

function ClearButton(props: { onCleared: () => void }) {
  const app = useContext(AppContext);
  return (
    <button
      type="button"
      class="btn bg-transparent font-medium text-[#c4c4cc] hover:text-[#ff9b94]"
      title="Remove keys, providers, favorites, links and settings from this browser"
      onClick={async () => {
        if (!confirm("Remove everything Lurkle saved in this browser? This can’t be undone."))
          return;
        try {
          await clearAll();
          app.replaceAll(EMPTY);
          app.notify("Everything was removed.");
          props.onCleared();
        } catch {
          app.notify("Couldn’t clear browser storage.");
        }
      }}
    >
      Clear all
    </button>
  );
}
