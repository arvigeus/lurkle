import { createSignal, onSettled } from "solid-js";
import ChevronLeft from "@lucide/solid/icons/chevron-left";
import ChevronRight from "@lucide/solid/icons/chevron-right";
import X from "@lucide/solid/icons/x";
import { secure } from "../lib/url";

/** Images one at a time, full screen. Arrow keys and swipes move; Escape closes. */
export function Lightbox(props: { images: string[]; start: number; onClose: () => void }) {
  let dialog!: HTMLDialogElement;
  const [index, setIndex] = createSignal(() => props.start);
  const count = () => props.images.length;
  const step = (by: number) => setIndex((i) => (i + by + count()) % count());
  let touchX: number | undefined;

  onSettled(() => dialog.showModal());
  return (
    <dialog
      ref={dialog}
      aria-label="Images"
      onClose={() => props.onClose()}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") step(-1);
        if (event.key === "ArrowRight") step(1);
      }}
      onPointerDown={(event) => (touchX = event.clientX)}
      onPointerUp={(event) => {
        const moved = touchX === undefined ? 0 : event.clientX - touchX;
        touchX = undefined;
        if (Math.abs(moved) > 50) step(moved > 0 ? -1 : 1);
      }}
      class="m-0 size-full max-h-none max-w-none bg-black/95 p-0 text-white backdrop:bg-black/80"
    >
      <img
        src={secure(props.images[index()])}
        alt={"Image " + (index() + 1) + " of " + count()}
        class="absolute inset-0 m-auto max-h-[calc(100%-80px)] max-w-[calc(100%-24px)] object-contain select-none"
        draggable={false}
      />
      <p class="absolute top-5 left-6 text-sm text-white/70" aria-live="polite">
        {index() + 1} / {count()}
      </p>
      <button
        type="button"
        class="icon-btn absolute top-3 right-3"
        aria-label="Close"
        onClick={() => dialog.close()}
      >
        <X size={26} />
      </button>
      {count() > 1 && (
        <>
          <button
            type="button"
            class="icon-btn absolute top-1/2 left-3 -translate-y-1/2"
            aria-label="Previous image"
            onClick={() => step(-1)}
          >
            <ChevronLeft size={34} />
          </button>
          <button
            type="button"
            class="icon-btn absolute top-1/2 right-3 -translate-y-1/2"
            aria-label="Next image"
            onClick={() => step(1)}
          >
            <ChevronRight size={34} />
          </button>
        </>
      )}
    </dialog>
  );
}
