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
    <select
      aria-label={props.label ?? "Country"}
      class="flag h-11 max-w-[clamp(150px,18vw,240px)] min-w-0 truncate rounded-control bg-transparent px-1 [field-sizing:content] hover:bg-white/5 max-md:max-w-[34vw] [&_option]:bg-panel"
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
  );
}
