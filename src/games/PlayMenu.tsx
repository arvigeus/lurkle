import { createMemo, createSignal, For, createEffect, Show, useContext } from "solid-js";
import Play from "@lucide/solid/icons/play";
import { AppContext } from "../app/context";
import { describeError, ServiceError } from "../lib/http";
import { openExternal } from "../lib/url";
import { isRomM, MODE_LABEL, type Provider } from "../providers/provider";
import { MenuItem, SplitMenu } from "../ui/Menu";
import type { Game } from "./catalog";
import { downloadRom, gameAddress, gameProviders, resolveRomM } from "./providers";
import { systems, threadedCores } from "./systems";

export function PlayMenu(props: {
  game: Game;
  igdb?: string;
  year?: string;
  pending?: boolean;
  addRom: () => void;
  canImport: boolean;
  play: (game: Game, tab?: Window) => void;
}) {
  const app = useContext(AppContext);
  const [loading, setLoading] = createSignal("");
  let active: AbortController | undefined;
  createEffect(
    () => props.game.id,
    () => () => active?.abort(),
  );
  const threaded = () =>
    threadedCores.includes(systems.find((s) => s.name === props.game.system)?.core ?? "");
  async function launch(provider: Provider, url: string) {
    if (active) return;
    if (provider.mode === "link") return openExternal(url);
    const game = props.game;
    const controller = new AbortController();
    active = controller;
    setLoading(provider.name);
    let tab: Window | null = null;
    try {
      // Reserve the tab during the click, before any asynchronous lookup.
      if (provider.mode === "romm" || threaded()) {
        tab = window.open("about:blank", "_blank");
        if (!tab) throw new ServiceError("Allow pop-ups for Lurkle to open this player.");
        tab.opener = null;
        tab.document.body.textContent = "Loading " + game.title + "…";
      }
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(300000)]);
      const rom = isRomM(provider.mode) ? await resolveRomM(url, game, signal) : undefined;
      signal.throwIfAborted();
      if (rom && provider.mode === "romm" && tab) {
        tab.location.replace(rom.player);
      } else {
        const file = await downloadRom(rom?.content ?? url, game, !!rom, signal);
        signal.throwIfAborted();
        if (!tab?.closed) props.play({ ...game, file }, tab ?? undefined);
      }
    } catch (error) {
      tab?.close();
      if (!controller.signal.aborted)
        app.notify(
          describeError(
            error,
            "Couldn’t reach " + provider.name + ". Check the URL, sign-in and CORS settings.",
          ),
        );
    } finally {
      active = undefined;
      setLoading("");
    }
  }
  const choices = createMemo(() =>
    gameProviders(app.settings.providers(), props.game.system).map((provider) => {
      try {
        const url = gameAddress(provider, props.game, props.igdb, props.year);
        const local = provider.mode === "rom" || provider.mode === "rommLocal";
        return {
          name: provider.name,
          note: MODE_LABEL[provider.mode],
          run: local && props.pending ? undefined : () => void launch(provider, url),
        };
      } catch (error) {
        return { name: provider.name, note: describeError(error), run: undefined };
      }
    }),
  );
  const primary = () => {
    if (props.game.file)
      return props.pending
        ? undefined
        : { name: "Play locally", run: () => props.play(props.game) };
    const choice = choices().find((c) => c.run);
    if (choice?.run) return { name: choice.name, run: choice.run };
  };
  return (
    <Show
      when={!loading()}
      fallback={
        <button class="btn" onClick={() => active?.abort()}>
          Cancel · {loading()}
        </button>
      }
    >
      <SplitMenu
        label={
          <span class="flex items-center gap-2">
            <Play size={18} />
            Play
          </span>
        }
        options="Play options"
        action={primary()}
      >
        <Show when={props.game.file}>
          <MenuItem disabled={props.pending} onClick={() => props.play(props.game)}>
            Play locally
          </MenuItem>
        </Show>
        <For each={choices()}>
          {(choice) => (
            <MenuItem disabled={!choice.run} note={choice.note} onClick={choice.run}>
              {choice.name}
            </MenuItem>
          )}
        </For>
        <Show when={!props.game.file}>
          <MenuItem disabled={!props.canImport} onClick={props.addRom}>
            Add ROM
          </MenuItem>
        </Show>
        <MenuItem onClick={() => app.openSettings({ newProvider: "games" })}>
          Add game provider
        </MenuItem>
      </SplitMenu>
    </Show>
  );
}
