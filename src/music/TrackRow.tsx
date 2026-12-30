import { Show, useContext } from "solid-js";
import Play from "@lucide/solid/icons/play";
import { AppContext } from "../app/context";
import { describeError } from "../lib/http";
import { clock, joinInfo } from "../lib/text";
import { itemKey, type Playable } from "../media";
import { Art } from "../ui/Art";
import { FavoriteButton } from "../ui/FavoriteButton";
// A row is as wide as the list, never its text: the list's one column is minmax(0, 1fr).
export const rowClass =
  "group flex min-w-0 flex-1 items-center gap-3.5 px-3 py-2 text-left hover:text-accent aria-[current=true]:text-accent max-sm:gap-2.5 max-sm:px-0 max-sm:py-[7px]";
export const itemClass =
  "flex min-w-0 items-center rounded-[10px] pr-1 hover:bg-white/4 has-[[aria-current=true]]:bg-white/4 max-sm:p-0";

export function TrackRow(props: {
  track: Playable;
  highlighted?: boolean;
  queue: () => readonly Playable[];
}) {
  const app = useContext(AppContext);
  const current = () => app.player.currentKey() === itemKey(props.track);
  return (
    <li class={[itemClass, props.highlighted && "bg-accent-soft"]}>
      <button
        type="button"
        class={rowClass}
        aria-current={current() ? "true" : undefined}
        aria-label={"Play " + props.track.name}
        onClick={() => {
          try {
            app.player.playTrack(props.track, props.queue);
          } catch (error) {
            app.notify(describeError(error, "Couldn’t play this track."));
          }
        }}
      >
        <Play
          size={17}
          stroke-width={1.6}
          class="shrink-0 group-aria-[current=true]:fill-current max-sm:hidden"
        />
        <Art
          src={props.track.art}
          name={props.track.name}
          class="size-[54px] rounded-md max-sm:size-11"
        />
        <span class="min-w-0 flex-1">
          <span class="block truncate font-semibold">{props.track.name}</span>
          <small class="block truncate text-muted">
            {joinInfo(props.track.artist, props.track.album)}
          </small>
        </span>
        <Show when={props.track.durationMs}>
          {(ms) => (
            <small class="text-muted tabular-nums max-sm:text-xs">{clock(ms() / 1000)}</small>
          )}
        </Show>
      </button>
      <Show
        when={props.track.kind !== "chapter" && props.track.kind !== "performance" && props.track}
      >
        {(item) => <FavoriteButton item={item()} size={17} />}
      </Show>
    </li>
  );
}
