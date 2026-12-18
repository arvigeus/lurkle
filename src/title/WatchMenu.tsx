// "Watch" or "Read": the person's providers and links for one title, in one menu.
import { createMemo, createSignal, For, Show, useContext } from "solid-js";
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
  isHlsUrl,
  playsInLurkle,
  readingProviders,
  resolveTemplate,
  type Provider,
  type ProviderSpace,
  type TemplateValues,
} from "../providers/provider";
import { Dialog } from "../ui/Dialog";
import { MenuItem, SplitMenu } from "../ui/Menu";

export interface Episode {
  season?: number;
  episode?: number;
}

export function providerSpaceOf(item: Title | Book): ProviderSpace {
  if (item.kind === "book") return "books";
  return item.ref.source === "anime" ? "anime" : item.space;
}

export function templateValues(
  item: Title | Book,
  ids: Partial<TemplateValues>,
  at: Episode,
): TemplateValues {
  if (item.kind === "book")
    return {
      title: item.name,
      id: item.id,
      series: false,
      isbn: item.isbn,
      archiveId: item.archiveId,
      gutenbergId: item.gutenbergId ?? ids.gutenbergId,
      standardEbooksId: item.standardEbooksId ?? ids.standardEbooksId,
      artist: item.author,
    };
  return {
    title: item.name,
    id: item.ref.id,
    series: item.space === "series",
    imdbId: ids.imdbId ?? item.imdbId,
    tmdbId: ids.tmdbId ?? item.tmdbId,
    malId: item.malId,
    anilistId: ids.anilistId ?? item.anilistId,
    season: at.season,
    episode: at.episode,
  };
}

type Choice = { provider: Provider; url: string } | { provider: Provider; problem: string };

export function WatchMenu(props: {
  item: Title | Book;
  ids: Partial<TemplateValues>;
  at: Episode;
}) {
  const app = useContext(AppContext);
  const [adding, setAdding] = createSignal(false);
  const space = () => providerSpaceOf(props.item);
  const choices = createMemo<Choice[]>(() => {
    const values = templateValues(props.item, props.ids, props.at);
    const configured = app.settings.providers().filter((p) => p.space === space());
    const providers = space() === "books" ? readingProviders(configured, values) : configured;
    return providers.map((provider) => {
      try {
        return { provider, url: resolveTemplate(provider.url, values) };
      } catch (error) {
        const needsEpisode =
          values.series && (values.season === undefined || values.episode === undefined);
        return {
          provider,
          problem:
            needsEpisode && /\{(?:season|episode)\}/.test(provider.url)
              ? "Choose an episode first"
              : describeError(error, "Can’t build this address."),
        };
      }
    });
  });
  const links = () => (props.item.kind === "title" ? app.links.of(props.item) : []);
  const scan = () => props.item.kind === "book" && !!props.item.reader;

  function open(name: string, provider: Provider, url: string) {
    if (playsInLurkle(provider.mode, url)) app.player.playVideo(name, url, isHlsUrl(url));
    else openExternal(url);
  }

  const primary = createMemo(() => {
    const item = props.item;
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
        <Glasses size={18} />
        Read
      </span>
    </Show>
  );
  return (
    <>
      <SplitMenu
        label={label()}
        action={primary()}
        options={props.item.kind === "book" ? "Reading options" : "Watch options"}
      >
        <Show when={props.item.kind === "book" && props.item.reader}>
          {(reader) => (
            <MenuItem note="Internet Archive" onClick={() => openExternal(reader())}>
              Read scan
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
                  : choice.provider.mode === "stream"
                    ? "Plays here"
                    : undefined
              }
              onClick={() => "url" in choice && open(props.item.name, choice.provider, choice.url)}
            >
              {choice.provider.name}
            </MenuItem>
          )}
        </For>
        <For each={links()}>{(link) => <LinkItem link={link} />}</For>
        <Show when={!choices().length && !links().length && !scan()}>
          <p class="px-3 py-2 text-sm text-muted">
            No {space()} providers yet. Providers are address templates that say where titles play.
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
        <MenuItem onClick={() => openExternal(props.link.url)} note="Your link">
          {props.link.name}
        </MenuItem>
      </div>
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
