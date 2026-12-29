import { For } from "solid-js";
import ChevronDown from "@lucide/solid/icons/chevron-down";

export function CatalogPicker(props: {
  label: string;
  options: readonly { value: string; label: string }[];
  value?: string;
  onChange: (value: string | undefined) => void;
}) {
  const current = () => props.options.find((option) => option.value === props.value);
  return (
    <label class="relative inline-flex max-w-full items-center gap-1.5 rounded-control has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-accent">
      <span class="truncate" aria-hidden="true">
        {current()?.label ?? props.label}
      </span>
      <ChevronDown size={22} class="shrink-0 text-muted" aria-hidden="true" />
      <select
        aria-label={props.label + " catalog"}
        class="absolute inset-0 w-full cursor-pointer appearance-none opacity-0"
        onChange={(event) => props.onChange(event.currentTarget.value || undefined)}
      >
        <option value="" selected={!current()} class="bg-panel text-base">
          {props.label}
        </option>
        <For each={props.options}>
          {(option) => (
            <option value={option.value} selected={current() === option} class="bg-panel text-base">
              {option.label}
            </option>
          )}
        </For>
      </select>
    </label>
  );
}
