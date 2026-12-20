import { createMemo, For, Show } from "solid-js";
import { openExternal, secure } from "../lib/url";
import Play from "@lucide/solid/icons/play";
import { MenuItem, SplitMenu } from "../ui/Menu";
import type { Video } from "../sources/types";
/** One trailer opens directly; several share a menu. */
export function VideoMenu(props: { videos: Video[]; game?: boolean }) {
  const single = () => (props.game ? available()[0]?.name || "Video" : "Trailer");
  const plural = () => (props.game ? "Videos" : "Trailers");
  // Catalogs often name every trailer alike.
  const label = (trailer: Video, index: number) =>
    available().filter((t) => t.name === trailer.name).length > 1
      ? trailer.name + " " + (index + 1)
      : trailer.name;
  const available = createMemo(() => props.videos.filter((t) => secure(t.url)));
  return (
    <Show when={available()[0]}>
      {(first) => (
        <Show
          when={available().length > 1}
          fallback={
            <a
              class="btn btn-primary max-[510px]:px-2"
              title={single()}
              href={secure(first().url)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Play size={16} />
              <span class="max-[510px]:sr-only">{single()}</span>
            </a>
          }
        >
          <SplitMenu
            label={
              <>
                <Play size={16} />
                <span class="max-[510px]:sr-only">{plural()}</span>
              </>
            }
            options={props.game ? "Choose a video" : "Choose a trailer"}
            action={{ name: first().name, run: () => openExternal(first().url) }}
          >
            <For each={available()}>
              {(trailer, index) => (
                <MenuItem href={secure(trailer.url)}>{label(trailer, index())}</MenuItem>
              )}
            </For>
          </SplitMenu>
        </Show>
      )}
    </Show>
  );
}
