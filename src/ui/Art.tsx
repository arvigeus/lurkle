import { createSignal, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { secure } from "../lib/url";

/** Cover image, or the first letter of the name when there is none or it fails. */
export function Art(props: { src?: string; name: string; class?: string; fallback?: JSX.Element }) {
  const src = () => secure(props.src);
  // Resets whenever the address changes.
  const [failed, setFailed] = createSignal(() => (src(), false));
  return (
    <span
      class={[
        "grid shrink-0 place-items-center overflow-hidden rounded-card bg-raised text-2xl text-[#ccc] select-none",
        props.class,
      ]}
    >
      <Show when={src() && !failed()} fallback={props.fallback ?? props.name.slice(0, 1)}>
        <img
          src={src()}
          alt=""
          loading="lazy"
          decoding="async"
          class="size-full object-cover"
          onError={() => setFailed(true)}
        />
      </Show>
    </span>
  );
}
