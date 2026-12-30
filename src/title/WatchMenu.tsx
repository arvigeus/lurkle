// "Watch" or "Read": the person's providers and links for one title, in one menu.
import { createMemo, createSignal, For, Show, useContext } from "solid-js";
import Check from "@lucide/solid/icons/check";
import Glasses from "@lucide/solid/icons/glasses";
import Play from "@lucide/solid/icons/play";
import Trash from "@lucide/solid/icons/trash";
import { AppContext } from "../app/context";
import { describeError } from "../lib/http";
import { formText } from "../lib/text";
import { openExternal } from "../lib/url";
import { newLink, type TitleLink } from "../library/links";
import type { Book, Title } from "../media";
import {
  readingProviders,
  sameProvider,
  PROVIDER_SPACE_LABEL,
  resolveTemplate,
  type Provider,
  type TemplateValues,
} from "../providers/provider";
import { Dialog } from "../ui/Dialog";
import { MenuItem, SplitMenu } from "../ui/Menu";

import { matchesSpace, providerSpaceOf, templateValues } from "../providers/title";
type Choice = { provider: Provider; url: string } | { provider: Provider; problem: string };

export function WatchMenu(props: {
  item: Title | Book;
  ids: Partial<TemplateValues>;
  issue?: { name: string; url: string };
  browse?: { label: string; run: () => void };
  read?: () => void;
  listen?: () => void;
  selected?: Provider;
  onSelect?: (provider: Provider) => void;
}) {
  const app = useContext(AppContext);
  const [adding, setAdding] = createSignal(false);
  const space = () => providerSpaceOf(props.item);
  const audio = () => space() === "audiobooks";
  const choices = createMemo<Choice[]>(() => {
    const values = templateValues(
      props.item,
      props.ids,
      props.item.space === "series" ? { season: 1, episode: 1 } : {},
    );
    const configured = app.settings.providers().filter((p) => matchesSpace(p, space()));
    const providers = space() === "books" ? readingProviders(configured, values) : configured;
    return providers.map((provider) => {
      try {
        return { provider, url: resolveTemplate(provider.url, values) };
      } catch (error) {
        return { provider, problem: describeError(error, "Can’t build this address.") };
      }
    });
  });
  const links = () => (props.item.kind === "title" ? app.links.of(props.item) : []);
  const scan = () => props.item.kind === "book" && !!props.item.reader;

  function open(name: string, provider: Provider, url: string) {
    app.player.openProvider(name, provider, url);
  }

  const primary = createMemo(() => {
    const item = props.item;
    if (item.space === "series" || props.browse) return;
    if (audio() && props.listen) return { name: "Listen in Lurkle", run: props.listen };
    if (props.read) return { name: "Read in Lurkle", run: props.read };
    if (audio() && item.kind === "book" && item.link) {
      const url = item.link;
      return { name: "Apple Books", run: () => openExternal(url) };
    }
    if (item.kind === "book" && item.reader) {
      const url = item.reader;
      return { name: "Internet Archive", run: () => openExternal(url) };
    }
    const choice = choices().find((c) => "url" in c);
    if (choice)
      return {
        name: choice.provider.name,
        run: () => open(item.name, choice.provider, choice.url),
      };
    const link = links()[0];
    if (link) return { name: link.name, run: () => openExternal(link.url) };
  });
  const label = () => (
    <Show
      when={props.item.kind === "book"}
      fallback={
        <span class="flex items-center gap-2">
          <Play size={16} />
          Watch online
        </span>
      }
    >
      <span class="flex items-center gap-2">
        <Show
          when={audio()}
          fallback={
            <>
              <Glasses size={18} />
              Read
            </>
          }
        >
          <Play size={16} />
          Listen
        </Show>
      </span>
    </Show>
  );
  return (
    <>
      <SplitMenu
        label={label()}
        action={primary()}
        options={
          audio()
            ? "Listening options"
            : props.item.kind === "book"
              ? "Reading options"
              : "Watch options"
        }
      >
        <Show when={props.issue}>
          {(issue) => (
            <MenuItem href={issue().url} note={issue().name}>
              Open original issue
            </MenuItem>
          )}
        </Show>
        <Show when={props.browse}>
          {(browse) => (
            <MenuItem note={browse().label} onClick={browse().run}>
              Read in Lurkle
            </MenuItem>
          )}
        </Show>
        <Show when={props.browse && props.read}>
          {(read) => (
            <MenuItem onClick={read()}>
              {props.issue ? "Read " + props.issue.name : "Start or resume reading"}
            </MenuItem>
          )}
        </Show>
        <Show
          when={
            audio() &&
            props.item.kind === "book" &&
            props.item.id.startsWith("appleaudio-") &&
            props.item.link
          }
        >
          {(link) => (
            <MenuItem note="Store listing" onClick={() => openExternal(link())}>
              Open in Apple Books
            </MenuItem>
          )}
        </Show>
        <Show when={props.item.kind === "book" && props.item.reader}>
          {(reader) => (
            <MenuItem note="Internet Archive" onClick={() => openExternal(reader())}>
              Open on Internet Archive
            </MenuItem>
          )}
        </Show>
        <For each={choices()}>
          {(choice) => (
            <MenuItem
              disabled={"problem" in choice}
              note={
                "problem" in choice
                  ? choice.problem
                  : choice.provider.mode !== "link"
                    ? "Plays here"
                    : undefined
              }
              onClick={() => {
                if ("url" in choice) {
                  if (props.onSelect) props.onSelect(choice.provider);
                  else open(props.item.name, choice.provider, choice.url);
                }
              }}
            >
              <span class="flex items-center justify-between gap-2">
                <span class="truncate">{choice.provider.name}</span>
                <Show when={props.selected && sameProvider(props.selected, choice.provider)}>
                  <Check aria-label="Selected" class="shrink-0 text-accent" size={16} />
                </Show>
              </span>
            </MenuItem>
          )}
        </For>
        <For each={links()}>{(link) => <LinkItem link={link} />}</For>
        <Show when={!choices().length && !links().length && !scan() && !props.browse}>
          <p class="px-3 py-2 text-sm text-muted">
            No {PROVIDER_SPACE_LABEL[space()]} providers yet. Providers are address templates that
            say where titles play.
          </p>
        </Show>
        <div class="my-1 border-t border-line" />
        <Show when={props.item.kind === "title"}>
          <MenuItem onClick={() => setAdding(true)}>Add a link for this title…</MenuItem>
        </Show>
        <MenuItem onClick={() => app.openSettings({ newProvider: space() })}>
          Add a provider…
        </MenuItem>
      </SplitMenu>
      <Show when={adding() && props.item.kind === "title" && props.item}>
        {(title) => <AddLinkDialog title={title()} onClose={() => setAdding(false)} />}
      </Show>
    </>
  );
}

function LinkItem(props: { link: TitleLink }) {
  const app = useContext(AppContext);
  return (
    <div class="flex items-center">
      <div class="min-w-0 flex-1">
        <MenuItem
          onClick={() => openExternal(props.link.url)}
          note={app.links.remote(props.link) ? "Subscribed list" : "Your link"}
        >
          {props.link.name}
        </MenuItem>
      </div>
      <Show when={!app.links.remote(props.link)}>
        <button
          type="button"
          class="icon-btn size-9"
          aria-label={"Remove link " + props.link.name}
          onClick={() =>
            app.links.remove(props.link).catch(() => app.notify("Couldn’t remove the link."))
          }
        >
          <Trash size={16} />
        </button>
      </Show>
    </div>
  );
}

function AddLinkDialog(props: { title: Title; onClose: () => void }) {
  const app = useContext(AppContext);
  const [problem, setProblem] = createSignal("");
  let form!: HTMLFormElement;
  return (
    <Dialog title="Add a link" onClose={props.onClose} class="w-[min(520px,100vw-24px)]">
      <form
        ref={form}
        class="grid gap-4 pt-2"
        onInput={() => setProblem("")}
        onSubmit={async (event) => {
          event.preventDefault();
          const data = new FormData(form);
          try {
            const link = newLink(props.title, formText(data, "url"), formText(data, "name"));
            await app.links.add(props.title, link);
            form.closest("dialog")?.close();
          } catch (error) {
            setProblem(describeError(error, "Couldn’t save the link."));
          }
        }}
      >
        <p class="text-muted">
          A page where {props.title.name} can be watched, such as a free film on YouTube.
        </p>
        <label class="grid gap-1.5 text-sm text-muted">
          Address
          <input
            class="field"
            name="url"
            type="url"
            required
            placeholder="https://"
            autocomplete="off"
          />
        </label>
        <label class="grid gap-1.5 text-sm text-muted">
          Name (optional)
          <input class="field" name="name" maxlength="60" autocomplete="off" />
        </label>
        <Show when={problem()}>
          <p role="alert" class="text-danger">
            {problem()}
          </p>
        </Show>
        <div class="flex justify-end">
          <button type="submit" class="btn btn-primary">
            Add link
          </button>
        </div>
      </form>
    </Dialog>
  );
}
