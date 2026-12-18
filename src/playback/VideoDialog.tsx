// A film or episode from a Direct stream provider, in a large window.
import { createSignal, onSettled, Show, useContext } from "solid-js";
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
      {(current) => <VideoWindow name={current.name} url={current.url} hls={current.hls} />}
    </Show>
  );
}

function VideoWindow(props: { name: string; url: string; hls: boolean }) {
  const app = useContext(AppContext);
  const { name, url, hls } = props;
  let media!: HTMLVideoElement;
  const [problem, setProblem] = createSignal(
    isBlockedHere(url) ? "This stream uses HTTP, which an HTTPS page can’t play." : "",
  );
  onSettled(() => {
    if (problem()) return;
    return startStream(media, url, hls, setProblem);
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
