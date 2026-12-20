import { createSignal } from "solid-js";
import type { JSX } from "@solidjs/web";
import ArrowLeft from "@lucide/solid/icons/arrow-left";

export function TitleFrame(props: {
  label: string;
  space: string;
  close: () => void;
  backRef?: (button: HTMLButtonElement) => void;
  backLabel?: string;
  children: JSX.Element;
}) {
  // On phones the top row stays in view, and gains a background once the page scrolls under it.
  const [scrolled, setScrolled] = createSignal(false);
  return (
    <div
      data-title-page
      class="fixed inset-0 z-[45] isolate flex flex-col bg-deep [--edge:max(4vw,calc((100vw-1540px)/2))] max-md:[--edge:18px]"
      role="region"
      aria-label={props.label}
    >
      <div
        class="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto wrap-anywhere overscroll-contain px-(--edge) pt-[22px] pb-[calc(var(--spacing-bar)+var(--spacing-video)+60px)] [scrollbar-color:#ffffff33_transparent] [scrollbar-width:thin] max-md:pt-[max(8px,env(safe-area-inset-top))]"
        onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 8)}
      >
        <div
          class={[
            "-ml-[10px] flex w-[min(100%+10px,740px)] items-center gap-2 rounded-xl transition-colors max-md:sticky max-md:top-0 max-md:z-10",
            scrolled() && "max-md:bg-deep/90 max-md:backdrop-blur-md",
          ]}
        >
          <button
            type="button"
            class="icon-btn text-white"
            ref={(button) => props.backRef?.(button)}
            aria-label={props.backLabel ?? "Back to the list"}
            title="Back (Escape)"
            onClick={props.close}
          >
            <ArrowLeft size={22} />
          </button>
          <span class="flex-1 font-[550] text-[#ddd]">{props.space}</span>
        </div>
        {props.children}
      </div>
    </div>
  );
}
