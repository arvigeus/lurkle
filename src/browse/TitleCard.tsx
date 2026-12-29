import { For, Show } from "solid-js";
import Check from "@lucide/solid/icons/check";
import { joinInfo } from "../lib/text";
import { itemKey, itemPath, type Book, type Title } from "../media";
import { Art } from "../ui/Art";

/** Second line of a card, such as "2021 · Drama" or "Tolkien · 1954". */
export function cardInfo(item: Title | Book): string {
  if (item.kind === "book") return joinInfo(item.author, item.year);
  return joinInfo(
    item.year,
    item.genres?.[0],
    item.ref.source === "anime" && (item.episodeCount ?? 0) > 1 && item.episodeCount + " episodes",
  );
}

function hoverText(item: Title | Book): string {
  return [
    item.name,
    cardInfo(item),
    item.kind === "title" && item.genres?.join(", "),
    item.kind === "title" && item.rating && item.rating.toFixed(1) + " / 10",
    item.kind === "book" && item.isbn && "ISBN " + item.isbn,
    item.kind === "title" && item.overview?.slice(0, 400),
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * A poster that opens the title. The item travels in the history entry, so the
 * page shows it at once instead of looking it up again.
 */
export function TitleCard(props: {
  item: Title | Book;
  search?: string;
  class?: string;
  subtitle?: string;
}) {
  return (
    <a
      href={itemPath(props.item) + (props.search ?? "")}
      state={JSON.stringify({ item: props.item })}
      title={hoverText(props.item)}
      class={["group relative block min-w-0", props.class]}
    >
      <Art src={props.item.art} name={props.item.name} class={POSTER} />
      <Show when={props.item.kind === "book" && props.item.id.startsWith("local-")}>
        <ReadyBadge label="Ready to read" />
      </Show>
      <span class={CARD_TITLE}>{props.item.name}</span>
      <small class={CARD_SUBTITLE} title={props.subtitle}>
        {props.subtitle ?? cardInfo(props.item)}
      </small>
    </a>
  );
}

export function ReadyBadge(props: { label: string }) {
  return (
    <span
      class="absolute top-2 left-2 rounded bg-deep/90 p-1 text-accent"
      role="img"
      aria-label={props.label}
      title={props.label}
    >
      <Check size={18} aria-hidden="true" />
    </span>
  );
}

export const POSTER = "aspect-[2/3] w-full transition-[filter] group-hover:brightness-110";
export const CARD_TITLE =
  "mt-2.5 block truncate font-semibold group-hover:text-accent max-md:mt-1.5 max-md:text-sm";
export const CARD_SUBTITLE = "block truncate text-[13px] text-muted";

export const GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(175px,1fr))] gap-x-5 gap-y-6.5 max-md:grid-cols-[repeat(auto-fill,minmax(min(140px,44%),1fr))] max-md:gap-x-3 max-md:gap-y-5";
export function TitleGrid(props: { items: readonly (Title | Book)[]; search?: string }) {
  return (
    <div class={GRID}>
      <For each={props.items} keyed={itemKey}>
        {(item) => <TitleCard item={item()} search={props.search} />}
      </For>
    </div>
  );
}
