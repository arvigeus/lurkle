import { expect, it, vi } from "vite-plus/test";
import * as v from "valibot";
import { readList } from "../providers/file";
import { Favorite, ProviderList } from "../schemas";
import { loadIssues, matchingIssues, subscribedBooks, periodicalBook } from "./periodicals";
import { browseTitles } from "../browse/titleCatalogs";

const issue = {
  name: "March",
  year: 1998,
  url: "https://example.org/march",
  pdf: "https://example.org/march.pdf",
};
const series = {
  id: "retro",
  name: "Retro",
  source: "Press",
  link: "https://example.org",
  issues: [issue],
};
it("keeps subscription issues in the feed and compact cards in favorites", () => {
  const list = readList(JSON.stringify({ periodicals: [series] }));
  expect(
    v.parse(ProviderList, { ...list, url: series.link, updated: 1, checked: 1 }).periodicals,
  ).toEqual([series]);
  const book = periodicalBook(series);
  expect(v.parse(Favorite, book)).toMatchObject({ id: "subscription-retro" });
  expect(book).not.toHaveProperty("issues");
});
it("rejects invalid subscription catalogs", () => {
  for (const rows of [
    [series, series],
    [{ ...series, issues: [] }],
    [{ ...series, issues: [{ ...issue, pdf: "javascript:void(0)" }] }],
  ]) {
    expect(() => readList(JSON.stringify({ periodicals: rows }))).toThrow();
  }
});
it("filters by publisher and actual issue years", () => {
  const rows = [{ ...series, issues: [issue, { ...issue, year: 2001 }] }];
  expect(subscribedBooks(rows, "press", "creator", { minYear: "1999", maxYear: "2000" })).toEqual(
    [],
  );
  expect(subscribedBooks(rows, "press", "creator", { minYear: "2001" })).toHaveLength(1);
  expect(subscribedBooks(rows, "press", "title", {})).toEqual([]);
  expect(subscribedBooks(rows, "retro", "title", { periodicalSource: "archive" })).toEqual([]);
});
it("skips Archive requests when browsing the subscription alone", async () => {
  const fetcher = vi.spyOn(globalThis, "fetch");
  try {
    await browseTitles(
      {
        space: "books",
        shelf: "periodicals",
        anime: false,
        manga: false,
        query: "",
        filters: { periodicalSource: "subscription" },
      },
      1,
      {},
      "US",
      new AbortController().signal,
      vi.fn(),
    );
    expect(fetcher).not.toHaveBeenCalled();
  } finally {
    fetcher.mockRestore();
  }
});

it("resolves a relative issue list beside the subscription and checks its contents", async () => {
  const remote = { ...series, issues: "periodicals/retro.json", years: [1998] };
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json([issue]))
    .mockResolvedValueOnce(Response.json([{ ...issue, url: "http://example.org" }]));
  try {
    const list = readList(JSON.stringify({ periodicals: [remote] }));
    expect(subscribedBooks(list.periodicals!, "", undefined, { minYear: "2000" })).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
    const load = () =>
      loadIssues(remote, "https://example.org/s/feed.json", new AbortController().signal);
    expect(await load()).toEqual([issue]);
    expect(fetcher.mock.calls[0][0]).toBe("https://example.org/s/periodicals/retro.json");
    await expect(load()).rejects.toThrow("invalid");
  } finally {
    fetcher.mockRestore();
  }
});

it("keeps issue positions when searching and sorting covers", () => {
  const items = [issue, { ...issue, name: "April", year: 2000 }];
  expect(
    matchingIssues(series, items, "apr", "title", { minYear: "1999" }).map((row) => row.index),
  ).toEqual([1]);
  expect(
    matchingIssues(series, items, "", undefined, { sort: "newest" }).map((row) => row.index),
  ).toEqual([1, 0]);
});

it("uses the broad Open Library subject only when selected", async () => {
  const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ docs: [] }));
  try {
    await browseTitles(
      {
        space: "books",
        shelf: "periodicals",
        anime: false,
        manga: false,
        query: "Press",
        searchBy: "creator",
        filters: { periodicalSource: "openlibrary", sort: "newest" },
      },
      1,
      {},
      "US",
      new AbortController().signal,
      vi.fn(),
    );
    const url = new URL(fetcher.mock.calls[0][0] as string);
    expect(url.hostname).toBe("openlibrary.org");
    expect(url.searchParams.get("q")).toBe('author:"Press" AND subject:"Periodicals"');
    expect(url.searchParams.get("sort")).toBe("new");
  } finally {
    fetcher.mockRestore();
  }
});
it("shows only the selected catalog provider’s magazines", () => {
  const titles = subscribedBooks(
    [series, { ...series, source: "Other", id: "second" }],
    "",
    undefined,
    { periodicalSource: "provider-Other" },
  );
  expect(titles.map((item) => item.id)).toEqual(["subscription-second"]);
});
it("uses the last illustrated issue in the newest year, with the catalog cover as fallback", () => {
  const art = "https://example.org/cover.jpg";
  const latest = "https://example.org/latest.jpg";
  expect(
    periodicalBook({
      ...series,
      art,
      issues: [
        { ...issue, art, year: 2002 },
        { ...issue, art: latest, year: 2002 },
        { ...issue, art },
        { ...issue, year: 2003 },
      ],
    }).art,
  ).toBe(latest);
  expect(periodicalBook({ ...series, art }).art).toBe(art);
  expect(periodicalBook({ ...series, art, issues: "issues.json" }).art).toBe(art);
});
