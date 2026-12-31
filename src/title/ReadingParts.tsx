import { formText } from "../lib/text";
import { Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import ExternalLink from "@lucide/solid/icons/external-link";
import X from "@lucide/solid/icons/x";
import type { Provider } from "../providers/provider";
import { searchesReadingPart } from "../providers/reading";
import { Art } from "../ui/Art";

export function ReadingRow(props: {
  name: string;
  art?: string;
  description?: string;
  action?: string;
  chosen?: boolean;
  open: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-label={props.action ? props.name + ", " + props.action : undefined}
        aria-current={props.chosen ? "true" : undefined}
        class="flex w-full items-center gap-4 rounded-xl p-2 text-left hover:bg-white/5 aria-[current=true]:bg-accent-soft"
        onClick={() => props.open()}
      >
        <Art src={props.art} name={props.name} class="aspect-[3/4] w-16" />
        <span class="min-w-0 flex-1 wrap-anywhere">
          <span class="block font-semibold">{props.name}</span>
          <Show when={props.description}>
            <span class="mt-1 line-clamp-3 text-sm text-muted">{props.description}</span>
          </Show>
        </span>
      </button>
    </li>
  );
}

export function ReaderHeader(props: {
  name: string;
  part?: string;
  url: string;
  close: () => void;
  children?: JSX.Element;
}) {
  return (
    <header class="flex items-center gap-1 border-b border-line bg-panel px-4 pt-[env(safe-area-inset-top)] max-sm:px-2">
      <h2 class="min-w-0 flex-1 py-2 pl-2 font-semibold">
        <span class="block truncate">{props.name}</span>
        <Show when={props.part && props.part !== props.name}>
          <span class="block text-sm font-normal wrap-anywhere text-muted">{props.part}</span>
        </Show>
      </h2>
      {props.children}
      <a
        href={props.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Open original"
        title="Open original"
        class="icon-btn"
      >
        <ExternalLink size={18} />
      </a>
      <button
        class="icon-btn"
        type="button"
        aria-label="Close reader"
        onClick={() => props.close()}
      >
        <X size={22} />
      </button>
    </header>
  );
}

export function ProviderSearch(props: { provider?: Provider; open: (part: string) => void }) {
  return (
    <Show when={props.provider}>
      {(provider) => (
        <form
          class="mb-4 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const part = formText(new FormData(event.currentTarget), "part").trim();
            props.open(part);
          }}
        >
          <Show when={searchesReadingPart(provider())}>
            <input
              class="field min-w-0 flex-1"
              name="part"
              aria-label="Number or name"
              placeholder="Number or name (optional)"
            />
          </Show>
          <button type="submit" class="btn">
            Open {provider().name}
          </button>
        </form>
      )}
    </Show>
  );
}
