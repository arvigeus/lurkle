import { onSettled } from "solid-js";
import type { JSX } from "@solidjs/web";
import X from "@lucide/solid/icons/x";

/**
 * A modal dialog that opens when it mounts. Escape, the close button and a
 * click on the backdrop all close it; the owner then unmounts it.
 */
export function Dialog(props: {
  title: string;
  leading?: JSX.Element;
  onClose: () => void;
  children: JSX.Element;
  /** Its width, in place of the default. */
  class?: string;
}) {
  let dialog!: HTMLDialogElement;
  onSettled(() => dialog.showModal());
  return (
    <dialog
      ref={dialog}
      aria-label={props.title}
      onClose={() => props.onClose()}
      // The content fills the dialog, so only a click on the backdrop targets it.
      onClick={(event) => event.target === dialog && dialog.close()}
      class={[
        "m-auto max-h-[92dvh] overflow-hidden rounded-[20px] border border-edge bg-panel p-0 text-fg shadow-float",
        props.class ?? "w-[min(480px,95vw)]",
      ]}
    >
      <div class="flex max-h-[inherit] flex-col">
        <div class="flex items-center justify-between gap-3 px-6 pt-5 max-sm:px-4">
          {props.leading}
          <h2 class="min-w-0 flex-1 text-xl font-bold tracking-tight wrap-anywhere">
            {props.title}
          </h2>
          <button
            type="button"
            class="icon-btn -mr-2.5"
            aria-label="Close"
            onClick={() => dialog.close()}
          >
            <X size={20} />
          </button>
        </div>
        <div class="scrollbar-thin overflow-auto px-6 pb-6 max-sm:px-4">{props.children}</div>
      </div>
    </dialog>
  );
}
