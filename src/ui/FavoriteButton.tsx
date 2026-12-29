import { createSignal, useContext } from "solid-js";
import Star from "@lucide/solid/icons/star";
import { AppContext } from "../app/context";
import type { Saveable } from "../media";

export function FavoriteButton(props: { item: Saveable; class?: string; size?: number }) {
  const app = useContext(AppContext);
  const [busy, setBusy] = createSignal(false);
  const remote = () => app.favorites.remote(props.item);
  const saved = () => app.favorites.has(props.item);
  return (
    <button
      type="button"
      class={["icon-btn", props.class]}
      aria-pressed={saved() ? "true" : "false"}
      aria-label={
        remote() ? "From subscribed list" : saved() ? "Remove from favorites" : "Add to favorites"
      }
      title={remote() ? "From subscribed list" : "Favorite"}
      disabled={busy() || remote()}
      onClick={async () => {
        setBusy(true);
        try {
          await app.favorites.toggle(props.item);
        } catch {
          app.notify("Couldn’t update favorites.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <Star size={props.size ?? 20} fill={saved() ? "currentColor" : "none"} />
    </button>
  );
}
