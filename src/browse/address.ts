// The address holds what a space shows: `q` for the search, `view=favorites`,
// `catalog=anime`, and one parameter per filter. A title page adds its own.
import type { Filters } from "../sources/types";

/** Parameters of a title page, which the list beneath it ignores. */
export const TITLE_PARAMS = ["tab", "season", "episode", "issue"];

/** One value of a parameter from `useSearchParams`, which may repeat a key. */
export const param = (search: Partial<Record<string, string | string[]>>, key: string): string => {
  const value = search[key];
  return (Array.isArray(value) ? value[0] : value) ?? "";
};

export const asFilters = (search: Partial<Record<string, string | string[]>>): Filters =>
  Object.fromEntries(Object.keys(search).map((key) => [key, param(search, key)]));

function without(search: string, keys: readonly string[]): string {
  const params = new URLSearchParams(search);
  for (const key of keys) params.delete(key);
  const text = params.toString();
  return text ? "?" + text : "";
}

/** The list's own part of an address, which title links carry so Back restores the list. */
export const listSearch = (search: string) => without(search, TITLE_PARAMS);

/** What a space's header link reopens: catalog and filters, not the search or favorites. */
export const rememberedSearch = (search: string) =>
  without(search, ["q", "by", "view", ...TITLE_PARAMS]);

/** Order-independent comparison for memos of plain data. */
export const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
