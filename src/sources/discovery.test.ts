import { afterEach, expect, it, vi } from "vite-plus/test";
import type { Book } from "../media";
import { expandArchiveScan } from "./reading";
import {
  mergeParts,
  lastOpenedIndex,
  resumeIndex,
  archiveChapter,
  discoverArchive,
  knownParts,
  seriesTitle,
  supplements,
} from "./discovery";
import { releasePages } from "./mangadex";

const manga: Book = {
  kind: "book",
  space: "books",
  id: "manga-42",
  name: "Star Road",
  romaji: "Hoshi Road",
};
const signal = new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());

it("finds leading, internal and trailing gaps while keeping chapter and volume numbers distinct", () => {
  const rows = [2, 2.5, 5].map((chapterNumber) => ({ chapterNumber, name: "x" }));
  const found = [
    { id: "v", unit: "Volume", number: 1, title: "Star Road Vol 1" },
    { id: "c", unit: "Chapter", number: 3, title: "Star Road Ch. 3" },
  ] as const;
  const result = supplements(knownParts(manga, rows), [...found], 6);
  expect(result.missing.map((p) => p.number)).toEqual([1, 4, 6]);
  expect(result.extra).toEqual(found);
  expect(supplements(knownParts(manga, [...rows, ...rows]), [], 6).missing).toEqual([]);
  expect(supplements([], [], 5000000).missing).toEqual([]);
});
it("does not infer magazine issues from years or fill leading gaps for partial runs", () => {
  const book = { ...manga, id: "subscription-retro" };
  const parts = knownParts(
    book,
    ["003 – May 1999", "005 – June 1999", "1998", "2000"].map((name) => ({ name })),
  );
  expect(supplements(parts, []).missing).toEqual([{ unit: "Issue", number: 4 }]);
});
it("discovers other archive issues across collections and excludes the current item and near matches", async () => {
  const book = { ...manga, romaji: undefined, id: "comics-first", name: "Star Road #01" };
  expect(seriesTitle(book)).toBe("Star Road");
  const fetcher = vi.fn(async (url: string) => {
    const params = new URL(url).searchParams;
    const docs =
      params.get("page") === "1"
        ? [
            { identifier: "first", title: "Star Road #01" },
            { identifier: "third", title: "Star Road Issue 3" },
            { identifier: "wrong", title: "Star Road Returns #2" },
            { identifier: "year", title: "Star Road 1998" },
            { identifier: "../bad", title: "Star Road 2" },
          ]
        : [{ identifier: "dup", title: "Star Road #003" }];
    return Response.json({ response: { numFound: 201, docs } });
  });
  vi.stubGlobal("fetch", fetcher);
  const found = await discoverArchive(book, signal);
  const query = new URL(fetcher.mock.calls[0][0]).searchParams.get("q");
  expect(query).toContain("-access-restricted-item:true");
  expect(query).not.toContain("collection:");
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(found.map((p) => p.id)).toEqual(["third"]);
  expect(supplements(knownParts(book, []), found).missing).toEqual([{ unit: "Issue", number: 2 }]);
});
it("only opens exact standalone chapter scans with an English-language query", async () => {
  const fetcher = vi.fn(async (url: string) =>
    url.includes("advancedsearch")
      ? Response.json({
          response: {
            numFound: 2,
            docs: [
              { identifier: "vol", title: "Star Road Vol. 2" },
              { identifier: "scan", title: "Hoshi Road Chapter 3" },
            ],
          },
        })
      : Response.json({ metadata: { imagecount: "10" }, files: [] }),
  );
  vi.stubGlobal("fetch", fetcher);
  expect(await archiveChapter(manga, 2, signal)).toBeUndefined();
  const scan = await archiveChapter(manga, 3, signal);
  expect(scan?.image(1)).toContain("/scan/page/n0_");
  expect(new URL(fetcher.mock.calls[0][0]).searchParams.get("q")).toContain("language:eng");
  expect(fetcher).toHaveBeenCalledTimes(3);
});
it("uses an alternate release if the first chapter manifest fails", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(
      Response.json({
        baseUrl: "https://cdn.mangadex.network",
        chapter: { hash: "abc", data: ["a.jpg"] },
      }),
    );
  vi.stubGlobal("fetch", fetcher);
  const release = await releasePages("first", ["second"], signal);
  expect(release.origin).toBe("https://mangadex.org/chapter/second");
  expect(release.image(1)).toContain("a.jpg");
});

it("recognizes dated magazine scans without inferring numeric gaps between months", async () => {
  const book = { ...manga, id: "periodicals-msx", name: "MSX Magazine" };
  const docs = ["1992-07", "1990-08"].map((date) => ({
    identifier: "msx-" + date,
    title: "MSX Magazine (" + date + ")(ASCII)(JP)",
  }));
  vi.stubGlobal("fetch", async () => Response.json({ response: { numFound: 2, docs } }));
  const known = knownParts(book, [
    { name: "MSX Magazine 199207" },
    { name: "MSX Magazine 199112" },
  ]);
  const result = supplements(known, await discoverArchive(book, signal));
  expect(result.extra.map((p) => p.id)).toEqual(["msx-1990-08"]);
  expect(result.missing).toEqual([]);
});

it("merges numeric and decimal chapters, preferring original releases and separating volumes", () => {
  const original = [10, 2, 1].map((chapterNumber) => ({
    name: "Ch. " + chapterNumber,
    chapterNumber,
  }));
  const chapters = [3, 1.5, 2, 3].map((number) => ({
    number,
    unit: "Chapter" as const,
    id: String(number),
    title: "Star Road Ch. " + number,
  }));
  const volume = { unit: "Volume" as const, number: 1, id: "v1", title: "Star Road Volume 1" };
  const result = mergeParts(manga, original, [volume, ...chapters]);
  expect(result.readable).toEqual([
    original[2],
    chapters[1],
    original[1],
    chapters[0],
    original[0],
    volume,
  ]);
  expect(
    result.rows.map((row) => ("search" in row ? row.search : "name" in row ? row.name : row.title)),
  ).toEqual([
    "Ch. 1",
    "Star Road Ch. 1.5",
    "Ch. 2",
    "Star Road Ch. 3",
    "Chapter 4",
    "Chapter 5",
    "Chapter 6",
    "Chapter 7",
    "Chapter 8",
    "Chapter 9",
    "Ch. 10",
    "Star Road Volume 1",
  ]);
});
it("inserts dated archive rows chronologically and keeps unnumbered specials with the issue", () => {
  const book = { ...manga, id: "periodicals-msx", name: "MSX Magazine" };
  const items = ["MSX Magazine 199012", "Bonus disk", "MSX Magazine 199102"].map((name) => ({
    name,
  }));
  const jan = {
    number: 199101,
    unit: "Month" as const,
    id: "jan",
    title: "MSX Magazine (1991-01)(JP)",
  };
  const { rows } = mergeParts(book, items, [jan, { ...jan, id: "feb", number: 199102 }]);
  expect(rows).toEqual([items[0], items[1], jan, items[2]]);
});
it("merges a numbered subscription gap without changing existing rows", () => {
  const book = { ...manga, id: "subscription-test" };
  const items = [{ name: "001 – May 1999" }, { name: "003 – July 1999" }];
  const second = { number: 2, unit: "Issue" as const, id: "2", title: "Star Road #2" };
  const pending = mergeParts(book, items, []);
  expect(pending.rows[1]).toMatchObject({ search: "Issue 2" });
  expect(pending.readable).toEqual(items);
  expect(mergeParts(book, items, [second])).toEqual({
    rows: [items[0], second, items[1]],
    readable: [items[0], second, items[1]],
  });
});
it("keeps reader navigation and page position when a discovered item resolves to multiple scans", () => {
  const volumes = [
    { name: "1", count: 10 },
    { name: "2", count: 0, archiveScan: "two", origin: "https://archive.org/details/two" },
    { name: "3", count: 5 },
  ];
  const scans = [
    { name: "Part_A", count: 3 },
    { name: "Part_B", count: 7 },
  ];
  const back = expandArchiveScan({ volumes, volume: 1, page: 0 }, scans);
  expect(back.volume).toBe(2);
  expect(back.page).toBe(7);
  expect(back.volumes.map((v) => v.name)).toEqual(["1", "2 · Part A", "2 · Part B", "3"]);
  expect(back.volumes[1].origin).toBe(volumes[1].origin);
  const forward = expandArchiveScan({ volumes, volume: 1, page: 1 }, scans);
  expect(forward.volume).toBe(1);
  expect(forward.page).toBe(1);
});

it("starts with the first readable release and skips inferred gaps", () => {
  const queue = mergeParts(
    manga,
    [{ name: "Third", chapterNumber: 3, chapter: "3" }],
    [],
    4,
  ).readable;
  expect(queue[resumeIndex(queue)]).toMatchObject({ chapter: "3" });
  expect(resumeIndex([])).toBe(-1);
});
it("resumes by chapter or Archive ID across reorderings and falls back by name", () => {
  const archive = { unit: "Chapter" as const, number: 2, id: "scan", title: "Two" };
  const rows = [{ name: "One", chapter: "1" }, archive, { name: "Three", chapter: "3" }];
  const saved = { volume: "Three", page: 8, edition: "series" };
  expect(resumeIndex(rows, { ...saved, chapter: "3", volume: "Old title" })).toBe(2);
  expect(resumeIndex(rows, { ...saved, chapter: "replaced" })).toBe(2);
  expect(resumeIndex(rows, { ...saved, archiveId: "scan" })).toBe(1);
  expect(resumeIndex(rows, { ...saved, volume: "Removed" })).toBe(0);
  expect(resumeIndex([{ name: "May" }, { name: "June" }], { ...saved, volume: "June" })).toBe(1);
});
it("restores the saved scan and page within an Archive bundle", () => {
  const volumes = [{ name: "Two", archiveScan: "scan", resumeScan: "Two · B", count: 0 }];
  const result = expandArchiveScan({ volumes, volume: 0, page: 6 }, [
    { name: "A", count: 2 },
    { name: "B", count: 9 },
  ]);
  expect(result).toMatchObject({ volume: 1, page: 6 });
  expect(result.volumes[1].archiveId).toBe("scan");
});

it("highlights only a matched bookmark while Read can still start at the beginning", () => {
  const rows = [
    { name: "One" },
    { name: "Two", chapter: "c2" },
    { id: "a3", title: "Third", unit: "Chapter" as const, number: 3 },
  ];
  const saved = { edition: "series", volume: "Removed", page: 1 };
  expect(lastOpenedIndex(rows)).toBe(-1);
  expect(lastOpenedIndex(rows, saved)).toBe(-1);
  expect(resumeIndex(rows, saved)).toBe(0);
  expect(lastOpenedIndex(rows, { ...saved, chapter: "c2" })).toBe(1);
  expect(lastOpenedIndex(rows, { ...saved, archiveId: "a3" })).toBe(2);
  expect(lastOpenedIndex(rows, { ...saved, volume: "One" })).toBe(0);
});
