// Genres, sorting and client-side filtering shared by the movie and series catalogs.
import type { Title } from "../media";
import type { Filters } from "./types";

export const SORTS = {
  popular: "Popularity",
  rating: "Rating",
  votes: "Votes",
  newest: "Newest",
  oldest: "Oldest",
} as const;
export type Sort = keyof typeof SORTS;

const SORT_FIELD: Partial<Record<string, "rating" | "votes" | "year" | "popularity">> = {
  rating: "rating",
  votes: "votes",
  newest: "year",
  oldest: "year",
  popular: "popularity",
};

/**
 * Apply filters to rows a catalog couldn't filter itself, such as search results.
 * Rows without a value for a filter are dropped by it.
 */
export function filterTitles(rows: Title[], f: Filters): Title[] {
  const kept = rows.filter(
    (x) =>
      (!f.genre || x.genres?.includes(f.genre)) &&
      (!f.minYear || Number(x.year) >= Number(f.minYear)) &&
      (!f.maxYear || Number(x.year) <= Number(f.maxYear)) &&
      (!f.rating || (x.rating ?? 0) >= Number(f.rating)) &&
      (!f.votes || (x.votes ?? 0) >= Number(f.votes)) &&
      (!f.country || x.countries?.includes(f.country.toUpperCase()) === true),
  );
  const field = f.sort ? SORT_FIELD[f.sort] : undefined;
  if (field) {
    const direction = f.sort === "oldest" ? -1 : 1;
    kept.sort((a, b) => (Number(b[field] ?? 0) - Number(a[field] ?? 0)) * direction);
  }
  return kept;
}
