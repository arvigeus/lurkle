import * as v from "valibot";
import { PeriodicalIssues } from "../schemas";
import { getJson, ServiceError } from "../lib/http";
import type { Book } from "../media";
import type { ProviderList } from "../providers/list";
import type { Filters } from "./types";

export type Periodical = NonNullable<ProviderList["periodicals"]>[number];

export function latestArt(issues: Issue[]) {
  let latest: Issue | undefined;
  for (const issue of issues)
    if (issue.art && (!latest || issue.year >= latest.year)) latest = issue;
  return latest?.art;
}

export function periodicalBook(series: Periodical): Book {
  return {
    kind: "book",
    space: "books",
    id: "subscription-" + series.id,
    name: series.name,
    author: series.source,
    link: series.link,
    art: Array.isArray(series.issues) ? (latestArt(series.issues) ?? series.art) : series.art,
  };
}

export function subscribedBooks(
  series: Periodical[],
  query: string,
  field: string | undefined,
  filters: Filters,
) {
  const catalog = filters.periodicalSource;
  if (catalog?.startsWith("provider-"))
    series = series.filter((row) => "provider-" + row.source === catalog);
  else if (catalog && catalog !== "subscription") return [];
  const term = query.trim().toLowerCase();
  const entries = series.flatMap((item) => {
    const fields =
      field === "creator"
        ? [item.source]
        : field === "title"
          ? [item.name]
          : [item.name, item.source];
    if (!fields.some((value) => value.toLowerCase().includes(term))) return [];
    const dates = Array.isArray(item.issues) ? item.issues.map((issue) => issue.year) : item.years;
    if (!dates?.length) return [{ book: periodicalBook(item), first: Infinity, last: 0 }];
    const years = dates.filter(
      (year) =>
        (!filters.minYear || year >= Number(filters.minYear)) &&
        (!filters.maxYear || year <= Number(filters.maxYear)),
    );
    return years.length
      ? [{ book: periodicalBook(item), first: Math.min(...years), last: Math.max(...years) }]
      : [];
  });
  if (filters.sort === "oldest") entries.sort((a, b) => a.first - b.first);
  if (filters.sort === "newest") entries.sort((a, b) => b.last - a.last);
  return entries.map((entry) => entry.book);
}

export type Issue = v.InferOutput<typeof PeriodicalIssues>[number];

export async function loadIssues(
  series: Periodical,
  feedUrl: string,
  signal: AbortSignal,
): Promise<Issue[]> {
  if (Array.isArray(series.issues)) return series.issues;
  const url = new URL(series.issues, feedUrl);
  const parsed = v.safeParse(PeriodicalIssues, await getJson<unknown>(url.href, { signal }));
  if (!parsed.success) throw new ServiceError("This magazine’s issue list is invalid.");
  return parsed.output;
}

export function matchingIssues(
  series: Periodical,
  issues: Issue[],
  query: string,
  field: string | undefined,
  filters: Filters,
) {
  const term = query.trim().toLowerCase();
  const rows = issues.flatMap((issue, index) => {
    if (
      (filters.minYear && issue.year < Number(filters.minYear)) ||
      (filters.maxYear && issue.year > Number(filters.maxYear))
    )
      return [];
    const title = [series.name, issue.name, String(issue.year)];
    const fields =
      field === "creator" ? [series.source] : field === "title" ? title : [...title, series.source];
    return fields.some((value) => value.toLowerCase().includes(term)) ? [{ issue, index }] : [];
  });
  if (filters.sort === "newest") rows.reverse().sort((a, b) => b.issue.year - a.issue.year);
  if (filters.sort === "oldest") rows.sort((a, b) => a.issue.year - b.issue.year);
  return rows;
}
