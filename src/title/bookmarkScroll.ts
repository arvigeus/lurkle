import { createEffect } from "solid-js";
// Each tab mounts its own list. Wait for the initial bookmark, then leave
// scrolling to the user even if playback or the reader changes the highlight.
export function createBookmarkScroll(
  indexOf: () => number | undefined,
  reveal: (index: number) => void,
) {
  let finished = false;
  createEffect(indexOf, (index) => {
    if (finished || index === undefined) return;
    if (index < 0) {
      finished = true;
      return;
    }
    const frame = requestAnimationFrame(() => {
      finished = true;
      reveal(index);
    });
    return () => cancelAnimationFrame(frame);
  });
}
