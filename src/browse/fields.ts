// Filter fields, as data. The filter dialog renders them; the address holds their
// values under each field's key.
import type { Filters } from "../sources/types";

export interface Option {
  group?: string;
  value: string;
  label: string;
}

export type Field =
  | { type: "toggle"; key: string; label: string }
  | {
      type: "select";
      key: string;
      label: string;
      /** Label of the empty choice. */
      any: string;
      options: Option[] | ((signal: AbortSignal) => Promise<Option[]>);
    }
  | { type: "number"; key: string; label: string; min?: number; max?: number; step?: number }
  | { type: "text"; key: string; label: string; placeholder?: string; pattern?: string }
  | {
      type: "tags";
      key: string;
      label: string;
      suggestions: (signal: AbortSignal) => Promise<string[]>;
    };

export const select = (
  key: string,
  label: string,
  options: Option[] | ((signal: AbortSignal) => Promise<Option[]>),
  any = "Any",
): Field => ({ type: "select", key, label, options, any });

export const choices = (values: readonly string[]): Option[] =>
  values.map((value) => ({ value, label: value }));

export const fromRecord = (record: Readonly<Partial<Record<string, string>>>): Option[] =>
  Object.entries(record).flatMap(([value, label]) =>
    label === undefined ? [] : [{ value, label }],
  );

export const yearFields = (min: number): Field[] => [
  { type: "number", key: "minYear", label: "From year", min, max: 2200 },
  { type: "number", key: "maxYear", label: "Through year", min, max: 2200 },
];

/** Ranges that must end after they start, with the message for each. */
export const RANGES = [
  ["minYear", "maxYear", "Choose an end year after the start year."],
  ["minRuntime", "maxRuntime", "Choose a longer maximum runtime."],
] as const;

/**
 * Keep the values the fields accept. A select with fixed options drops values it
 * doesn't offer, such as a genre of another catalog left in a saved address.
 */
export function cleanFilters(values: Filters, fields: readonly Field[]): Filters {
  const kept: Record<string, string> = {};
  for (const field of fields) {
    const value = values[field.key]?.trim();
    if (!value || (field.type === "toggle" && value !== "1")) continue;
    if (field.type === "select" && Array.isArray(field.options)) {
      if (!field.options.some((option) => option.value === value)) continue;
    } else if (field.type === "number" && !Number.isFinite(Number(value))) continue;
    kept[field.key] = value;
  }
  return kept;
}
