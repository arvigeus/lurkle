import Globe from "@lucide/solid/icons/globe";
import MapPinOff from "@lucide/solid/icons/map-pin-off";
import { For, Show } from "solid-js";
import { countryOptions, flagEmoji } from "../lib/regions";
import { useFlagFontWhereNeeded } from "../ui/Flag";

/** A borderless country select with flags, such as the toolbar's. */
export function CountryPicker(props: {
  value: string;
  onChange: (country: string) => void;
  /** Label of the empty value, such as "All countries". Leave out to require a country. */
  all?: string;
  /** Extra choices before the countries, such as stations without one. */
  extra?: { value: string; label: string }[];
  label?: string;
}) {
  useFlagFontWhereNeeded();
  return (
    <div class="md:contents max-md:relative max-md:grid max-md:size-[44px] max-md:shrink-0 max-md:place-items-center max-md:rounded-control max-md:has-[:focus-visible]:outline-2 max-md:has-[:focus-visible]:outline-accent">
      <span aria-hidden="true" class="flag text-[22px] md:hidden">
        {flagEmoji(props.value) || (props.value ? <MapPinOff size={20} /> : <Globe size={20} />)}
      </span>
      <select
        aria-label={props.label ?? "Country"}
        class="flag h-11 max-w-[clamp(150px,18vw,240px)] min-w-0 truncate rounded-control bg-transparent px-1 [field-sizing:content] hover:bg-white/5 max-md:absolute max-md:inset-0 max-md:size-full max-md:opacity-0 [&_option]:bg-panel"
        onChange={(event) => props.onChange(event.currentTarget.value)}
      >
        <Show when={props.all}>
          {(all) => (
            <option value="" selected={!props.value}>
              {all()}
            </option>
          )}
        </Show>
        <For each={props.extra ?? []}>
          {(option) => (
            <option value={option.value} selected={option.value === props.value}>
              {option.label}
            </option>
          )}
        </For>
        <For each={countryOptions()}>
          {(country) => (
            <option value={country.value} selected={country.value === props.value}>
              {flagEmoji(country.value)} {country.label}
            </option>
          )}
        </For>
      </select>
    </div>
  );
}
