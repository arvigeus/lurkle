import { createSignal, onCleanup } from "solid-js";

/** Match Tailwind's max-md layout, including changes on rotation. */
export function useMobile() {
  const media = matchMedia("(width < 48rem)");
  const [mobile, setMobile] = createSignal(media.matches);
  const update = () => setMobile(media.matches);
  media.addEventListener("change", update);
  onCleanup(() => media.removeEventListener("change", update));
  return mobile;
}
