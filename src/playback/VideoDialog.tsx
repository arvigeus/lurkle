// Direct media and embedded provider pages share one player slot.
import { createSignal, onSettled, Show, useContext } from "solid-js";
import ShieldCheck from "@lucide/solid/icons/shield-check";
import ShieldOff from "@lucide/solid/icons/shield-off";
import X from "@lucide/solid/icons/x";
import { keepScreenAwake } from "./wakeLock";
import ExternalLink from "@lucide/solid/icons/external-link";
import { AppContext } from "../app/context";
import { openExternal } from "../lib/url";
import { Dialog } from "../ui/Dialog";
import { isBlockedHere, startStream } from "./stream";

export default function VideoDialog() {
  const app = useContext(AppContext);
  const video = () => {
    const current = app.player.now();
    return current?.kind === "video" ? current : undefined;
  };
  return (
    <Show when={video()} keyed>
      {(current) =>
        current.embedded ? (
          <EmbeddedPlayer name={current.name} url={current.url} sandbox={current.sandbox} />
        ) : (
          <VideoWindow name={current.name} url={current.url} />
        )
      }
    </Show>
  );
}

function VideoWindow(props: { name: string; url: string }) {
  const app = useContext(AppContext);
  const { name, url } = props;
  let media!: HTMLVideoElement;
  const [problem, setProblem] = createSignal(
    isBlockedHere(url) ? "This stream uses HTTP, which an HTTPS page can’t play." : "",
  );
  onSettled(() => {
    if (problem()) return;
    let release: (() => void) | undefined;
    const stop = () => {
      release?.();
      release = undefined;
    };
    media.onplaying = () => {
      release ??= keepScreenAwake(() => {});
    };
    media.onpause = media.onended = stop;
    const destroy = startStream(media, url, false, (reason) => {
      stop();
      setProblem(reason);
    });
    return () => {
      stop();
      destroy();
    };
  });
  return (
    <Dialog title={name} onClose={() => app.player.stop()} class="w-[min(1280px,100vw-24px)]">
      <div class="grid gap-3">
        <video
          ref={media}
          controls
          playsinline
          class="aspect-video w-full rounded-xl bg-black"
          title={name}
        />
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p role="status" class="text-muted">
            {problem()}
          </p>
          <button
            type="button"
            class="btn flex items-center gap-2"
            onClick={() => openExternal(url)}
          >
            <ExternalLink size={16} />
            Open in a new tab
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function EmbeddedPlayer(props: { name: string; url: string; sandbox: boolean }) {
  const app = useContext(AppContext);
  const origin = new URL(props.url).origin;
  const sameOrigin = origin === location.origin;
  // The shield overrides the provider setting only for this playback.
  const [sandboxed, setSandboxed] = createSignal(sameOrigin || props.sandbox);
  const action = () => (sandboxed() ? "Reload without sandbox" : "Restore sandbox and reload");
  function toggleSandbox() {
    if (
      sandboxed() &&
      !confirm(
        `Reload ${origin} without sandbox protection for this video? Only continue if you trust this site. It may open popups or navigate away from Lurkle.`,
      )
    )
      return;
    setSandboxed(!sandboxed());
  }
  const [awake, setAwake] = createSignal(false);
  let dialog!: HTMLDialogElement;
  onSettled(() => {
    dialog.showModal();
    return keepScreenAwake(setAwake);
  });
  return (
    <dialog
      ref={dialog}
      aria-label={props.name}
      onClose={() => app.player.stop()}
      class="m-auto h-dvh max-h-none w-screen max-w-none bg-black p-0 text-fg"
    >
      <div class="flex h-full flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]">
        <header class="flex shrink-0 items-center gap-2 bg-panel px-2 py-1">
          <button
            type="button"
            class="icon-btn"
            aria-label="Close player"
            onClick={() => dialog.close()}
          >
            <X size={20} />
          </button>
          <div class="min-w-0 flex-1">
            <h2 class="truncate font-semibold">{props.name}</h2>
            <p class="truncate text-xs text-muted">
              {new URL(props.url).hostname} · {awake() ? "Screen stays on" : "Screen may sleep"}
            </p>
          </div>
          <Show when={!sameOrigin}>
            <button
              type="button"
              class="icon-btn"
              title={action()}
              aria-label={action()}
              onClick={toggleSandbox}
            >
              <Show when={sandboxed()} fallback={<ShieldOff size={19} class="text-accent" />}>
                <ShieldCheck size={19} />
              </Show>
            </button>
          </Show>
          <a
            class="icon-btn"
            href={props.url}
            target="_blank"
            rel="noopener noreferrer"
            title="Open in a new tab"
            aria-label="Open in a new tab"
            onClick={() => dialog.close()}
          >
            <ExternalLink size={19} />
          </a>
        </header>
        {/* Sandbox changes take effect on navigation. Mount a fresh frame for each choice. */}
        <Show keyed when={sandboxed() ? "protected" : "unprotected"}>
          {(mode) => (
            <iframe
              class="min-h-0 w-full flex-1 border-0"
              title={props.name}
              sandbox={
                mode === "unprotected"
                  ? undefined
                  : sameOrigin
                    ? "allow-scripts"
                    : "allow-scripts allow-same-origin"
              }
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
              allowfullscreen
              referrerpolicy={
                origin === "https://www.youtube.com" ? "strict-origin" : "no-referrer"
              }
              src={props.url}
            />
          )}
        </Show>
      </div>
    </dialog>
  );
}
