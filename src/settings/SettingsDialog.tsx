// Settings: keys, music playlist, providers, backup. Changes apply when saved.
import { createMemo, createSignal, For, onSettled, Show, untrack, useContext } from "solid-js";
import type { JSX } from "@solidjs/web";
import Download from "@lucide/solid/icons/download";
import ExternalLink from "@lucide/solid/icons/external-link";
import Info from "@lucide/solid/icons/info";
import MonitorDown from "@lucide/solid/icons/monitor-down";
import Pencil from "@lucide/solid/icons/pencil";
import Plus from "@lucide/solid/icons/plus";
import Trash from "@lucide/solid/icons/trash";
import Upload from "@lucide/solid/icons/upload";
import { AppContext, type SettingsRequest } from "../app/context";
import { download } from "../lib/download";
import { describeError } from "../lib/http";
import { count } from "../lib/text";
import { encodeProviders, MAX_FILE_SIZE, readProviders } from "../providers/file";
import { loadProviderList, refreshProviderList, type ProviderList } from "../providers/list";
import {
  combineProviders,
  isValidTemplate,
  MODE_LABEL,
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
import { Menu, MenuItem } from "../ui/Menu";
import { encodeBackup, readBackup } from "./backup";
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
  const [list, setList] = createSignal<ProviderList | null>(start.list);
  const [problem, setProblem] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  let dialogBody!: HTMLDivElement;

  const changed = createMemo(
    () =>
      JSON.stringify([keys(), playlist(), providers(), list()]) !==
      JSON.stringify([
        saved.keys(),
        saved.settings().playlist,
        saved.ownProviders(),
        saved.providerList(),
      ]),
  );
  const close = () => dialogBody.closest("dialog")?.close();

  async function save(event: SubmitEvent) {
    event.preventDefault();
    const typed = playlist().trim();
    const id = typed ? playlistId(typed) : "";
    if (typed && !id)
      return setProblem("The music playlist must be a YouTube Music playlist ID or link.");
    const cleanKeys = Object.fromEntries(
      Object.entries(keys()).flatMap(([key, value]) =>
        value?.trim() ? [[key, value.trim()]] : [],
      ),
    );
    setBusy(true);
    try {
      await saved.save({
        settings: { ...saved.settings(), keys: cleanKeys, playlist: id },
        providers: providers(),
        providerList: list(),
      });
      close();
    } catch {
      setProblem("Couldn’t save. Browser storage may be full or unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title="Settings" onClose={() => app.closeSettings()} class="w-[min(760px,95vw)]">
      <div ref={dialogBody}>
        <form id="settings" onSubmit={save} onInput={() => setProblem("")} class="grid pt-3">
          <Section
            title="Services"
            help="Keys unlock more catalogs and scores. They stay in this browser and go only to their own service. Like anything a web page keeps, a script running on this page could read them. Backups include your playlist, provider list subscription, favorites, title links and optionally API keys. Export providers separately below."
            tools={<BackupButtons onRestored={close} onError={setProblem} />}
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
            help="A provider is an address template that says where a title can be watched, read or played. Lurkle ships none. A provider list is a provider file that someone else keeps at an HTTPS address; Lurkle reloads it every hour and keeps the last copy if it can’t."
            tools={<ProviderFileButtons providers={providers()} onChange={setProviders} />}
          >
            <ProviderListEditor list={list()} onChange={setList} />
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
          <p class="mt-5 text-xs text-muted">
            Lurkle uses{" "}
            <a class="link" href="/licenses/lucide.txt">
              Lucide icons
            </a>
            ,{" "}
            <a class="link" href="/licenses/twemoji-country-flags.txt">
              Twemoji flags
            </a>{" "}
            and{" "}
            <a class="link" href="/licenses/hls.js.txt">
              hls.js
            </a>
            .
          </p>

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
              <button type="submit" class="btn btn-primary" disabled={busy() || !changed()}>
                Save
              </button>
            </div>
          </div>
        </form>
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
        <div class="ml-auto flex overflow-hidden rounded-[10px] border border-edge *:not-first:border-l *:not-first:border-edge">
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
    if (!p.name) return setProblem("Give the provider a name.");
    if (!isValidTemplate(p.url))
      return setProblem(
        "The address must be an HTTPS URL. Placeholders: {title} {id} {imdbId} {tmdbId} {malId} {anilistId} {season} {episode} {isbn} {archiveId} {gutenbergId} {standardEbooksId} {artist}.",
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
                    {PROVIDER_SPACE_LABEL[p.space]} · {MODE_LABEL[p.mode]} · {p.url}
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
                onChange={(e) => setForm({ ...form(), space: spaceOf(e.currentTarget.value) })}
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
                <option value="link" selected={form().mode === "link"}>
                  {MODE_LABEL.link}
                </option>
                <option value="stream" selected={form().mode === "stream"}>
                  {MODE_LABEL.stream}
                </option>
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
          <label class={LABEL}>
            Address template
            <input
              class="field"
              placeholder="https://example.org/title/{imdbId}"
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

/** Import and export of the person's own providers, as a provider file. */
function ProviderFileButtons(props: {
  providers: Provider[];
  onChange: (providers: Provider[]) => void;
}) {
  const app = useContext(AppContext);
  let fileInput!: HTMLInputElement;
  async function importFile(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > MAX_FILE_SIZE) throw new Error("The provider file is larger than 1 MB.");
      const next = combineProviders(props.providers, readProviders(await file.text()));
      props.onChange(next);
      app.notify(
        `Imported ${count(next.length - props.providers.length, "new provider")}. Save to keep them.`,
      );
    } catch (error) {
      app.notify(describeError(error, "Couldn’t read the file."));
    } finally {
      fileInput.value = "";
    }
  }
  return (
    <>
      <button
        type="button"
        class={SEGMENT}
        aria-label="Import providers"
        onClick={() => fileInput.click()}
      >
        <Download size={15} />
        Import
      </button>
      <button
        type="button"
        class={SEGMENT}
        aria-label="Export providers"
        disabled={!props.providers.length}
        onClick={() =>
          download("lurkle-providers.json", encodeProviders(props.providers), "application/json")
        }
      >
        <Upload size={15} />
        Export
      </button>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => void importFile(e.currentTarget.files?.[0])}
      />
    </>
  );
}

const spaceOf = (value: string): ProviderSpace =>
  PROVIDER_SPACES.find((s) => s === value) ?? "movies";
const modeOf = (value: string): ProviderMode => (value === "stream" ? "stream" : "link");

function ProviderListEditor(props: {
  list: ProviderList | null;
  onChange: (list: ProviderList | null) => void;
}) {
  const [address, setAddress] = createSignal(untrack(() => props.list?.url ?? ""));
  const [status, setStatus] = createSignal<{ busy?: boolean; error?: string }>({});
  async function load() {
    setStatus({ busy: true });
    try {
      props.onChange(await loadProviderList(address()));
      setStatus({});
    } catch (error) {
      setStatus({ error: describeError(error, "Couldn’t load the list.") });
    }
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
          value={address()}
          onInput={(e) => setAddress(e.currentTarget.value)}
        />
        <button
          type="button"
          class="btn"
          disabled={status().busy || !address().trim()}
          onClick={() => void load()}
        >
          {status().busy ? "Loading…" : "Load"}
        </button>
        <Show when={props.list}>
          <button
            type="button"
            class="btn"
            onClick={() => {
              props.onChange(null);
              setAddress("");
            }}
          >
            Remove
          </button>
        </Show>
      </div>
      <Show when={status().error}>
        {(error) => (
          <p role="alert" class="text-sm text-danger">
            {error()}
          </p>
        )}
      </Show>
      <Show when={props.list}>
        {(list) => (
          <p class="text-sm text-muted">
            {list().updated
              ? count(list().providers.length, "provider") +
                ", loaded " +
                when(list().updated) +
                "."
              : "Provider list not yet loaded."}
            <Show when={list().error}> Last check failed: {list().error}</Show>
          </p>
        )}
      </Show>
    </div>
  );
}

/** Move the library and optional service keys between browsers. */
function BackupButtons(props: { onRestored: () => void; onError: (message: string) => void }) {
  const app = useContext(AppContext);
  let fileInput!: HTMLInputElement;
  const current = () => ({
    settings: app.settings.settings(),
    providerList: app.settings.providerList(),
    favorites: app.favorites.all(),
    links: app.links.all(),
  });
  const exportBackup = (withKeys: boolean) =>
    download("lurkle-backup.json", encodeBackup(current(), withKeys), "application/json");
  async function restore(file: File | undefined) {
    if (!file) return;
    try {
      const text = await file.text();
      const saved = current();
      const next = readBackup(text, saved);
      const subscription = next.providerList !== saved.providerList ? next.providerList : null;
      const listMessage = subscription
        ? "\nSubscribe to the provider list at " + new URL(subscription.url).origin + "?"
        : "";
      const keyMessage =
        next.settings.keys === saved.settings.keys
          ? "Your API keys will stay unchanged."
          : "This will also replace your API keys.";
      if (
        !confirm(
          `Replace your playlist, favorites and title links? ${keyMessage}${listMessage}\n\nThe backup contains ${count(next.favorites.length, "favorite")} and ${count(next.links.length, "title link")}.`,
        )
      )
        return;
      await saveAll(next);
      app.settings.restoreLibrarySettings(next.settings, next.providerList);
      app.favorites.reset(next.favorites);
      app.links.reset(next.links);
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
        title="Restore playlist, provider list subscription, favorites, title links and optional API keys from a backup"
        onClick={() => fileInput.click()}
      >
        <Download size={15} />
        Import
      </button>
      <Menu
        class={SEGMENT}
        title="Back up playlist, provider list subscription, favorites, title links and optional API keys"
        label={
          <>
            <Upload size={15} />
            Export
          </>
        }
      >
        <MenuItem onClick={() => exportBackup(false)} note="Keys stay in this browser.">
          Backup without API keys
        </MenuItem>
        <MenuItem onClick={() => exportBackup(true)} note="Anyone with the file can use them.">
          Backup with API keys
        </MenuItem>
      </Menu>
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
