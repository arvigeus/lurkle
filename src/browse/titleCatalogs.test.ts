import { afterEach, expect, it, vi } from "vite-plus/test";
import { searchAnilistPeople, anilistAppearances } from "../sources/anilist";
import { browseTitles, titleFields, searchModes } from "./titleCatalogs";
import { bookQuery, searchAuthors, browseBooks } from "../sources/openlibrary";
import { searchTmdbPeople } from "../sources/tmdb";
import { searchTvmazePeople, tvmazeCredits } from "../sources/tvmaze";

const base = { space: "movies", query: "", anime: false, manga: false } as const;
it("offers people only when a people catalog is available", () => {
  expect(searchModes(base, { omdb: "key" })).toEqual([]);
  expect(searchModes(base, { tmdb: "key" })).toContainEqual(["people", "People"]);
  expect(searchModes({ ...base, space: "series" }, {})).toContainEqual(["people", "People"]);
  expect(searchModes({ ...base, anime: true }, { tmdb: "key" })).toContainEqual([
    "characters",
    "Characters",
  ]);
  expect(searchModes({ ...base, space: "books", manga: true }, {})).toContainEqual([
    "staff",
    "Staff",
  ]);
});
it("scopes book searches while retaining archive and language constraints", () => {
  expect(bookQuery("Poetry", { language: "ENG" }, true, "subject")).toBe(
    'subject:"Poetry" AND language:eng AND ebook_access:public',
  );
  expect(bookQuery('A "title"', {}, false, "title")).toBe('title:"A \\"title\\""');
  expect(bookQuery("", {}, false, "subject")).toBe("subject:fantasy");
});
afterEach(() => vi.restoreAllMocks());
const signal = new AbortController().signal;
it("pages TMDB people by ID and keeps the department", async () => {
  const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({
      results: [{ id: 4, name: "A", known_for_department: "Acting" }],
      total_pages: 3,
    }),
  );
  const result = await searchTmdbPeople("A & B", 2, "token", signal);
  expect(new URL(fetcher.mock.calls[0][0] as string).searchParams.get("query")).toBe("A & B");
  expect(result).toMatchObject({ items: [{ tmdbPerson: 4, role: "Acting" }], next: 3 });
});
it("opens TVmaze people and keeps distinct roles on the same show", async () => {
  const row = { _embedded: { show: { id: 7, name: "Test" } } };
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json([{ person: { id: 3, name: "A", image: null } }]))
    .mockResolvedValueOnce(Response.json([row, row]))
    .mockResolvedValueOnce(Response.json([{ ...row, type: "Director" }]));
  expect((await searchTvmazePeople("A", signal)).items[0].tvmazePerson).toBe(3);
  expect((await tvmazeCredits(3, signal)).map((c) => c.job)).toEqual(["Cast", "Director"]);
});

it("pages authors by name and scopes public scans to the selected author ID", async () => {
  const docs = [
    { key: "OL1A", name: "Alex", top_work: "First" },
    { key: "OL2A", name: "Alex" },
  ];
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json({ docs: [...docs, { key: "OL3W", name: "Wrong type" }], numFound: 51 }),
    )
    .mockResolvedValueOnce(Response.json({ docs: [], numFound: 0 }));
  const page = await searchAuthors("Alex", 2, signal);
  expect(page).toEqual({ items: docs, next: 3 });
  const url = new URL(fetcher.mock.calls[0][0] as string);
  expect(url.pathname).toBe("/search/authors.json");
  expect(url.searchParams.get("q")).toBe("Alex");
  expect(url.searchParams.get("offset")).toBe("25");
  await browseBooks("author_key:" + page.items[1].key, 1, { language: "ENG" }, true, signal);
  expect(new URL(fetcher.mock.calls[1][0] as string).searchParams.get("q")).toBe(
    "author_key:OL2A AND language:eng AND ebook_access:public",
  );
});

it("keeps character and staff identities separate and preserves the selected catalog", async () => {
  const row = { id: 1, name: { full: "Sam", native: "サム" } };
  const response = (entry: typeof row) =>
    Response.json({ data: { Page: { results: [entry], pageInfo: { hasNextPage: true } } } });
  const staff = { ...row, primaryOccupations: ["Writer", "Artist"] };
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(response(row))
    .mockResolvedValueOnce(response(staff));
  expect(await searchAnilistPeople("characters", "Sam", false, 1, signal)).toMatchObject({
    items: [{ anilistCharacter: 1, role: "サム", manga: false }],
    next: 2,
  });
  expect(await searchAnilistPeople("staff", "Sam", true, 1, signal)).toMatchObject({
    items: [{ anilistStaff: 1, role: "Writer, Artist", manga: true }],
  });
});

it("links character appearances and manga credits to the correct title pages", async () => {
  const node = { id: 2, idMal: 7, format: "MOVIE", title: { romaji: "Test" } };
  const response = (edge: object) =>
    Response.json({
      data: {
        person: {
          name: { native: "Sam" },
          works: {
            pageInfo: { hasNextPage: false },
            edges: [edge, { node: null }, { node: { ...node, isAdult: true } }],
          },
        },
      },
    });
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(response({ node, characterRole: "MAIN" }))
    .mockResolvedValueOnce(
      response({ node: { ...node, format: "MANGA", staff: { edges: [] } }, staffRole: "Story" }),
    );
  expect((await anilistAppearances(1, true, false, 1, signal)).items).toMatchObject([
    { title: { space: "movies", malId: 7 }, job: "Main" },
  ]);
  expect((await anilistAppearances(1, false, true, 1, signal)).items).toMatchObject([
    { title: { space: "books", id: "manga-2" }, job: "Story" },
  ]);
  expect(fetcher.mock.calls[0][1]?.body).toContain("media(type:ANIME");
  expect(fetcher.mock.calls[1][1]?.body).toContain("staffMedia(type:MANGA");
});

it("offers the Archive switch for books and audiobooks, and switches audiobook sources", async () => {
  const books = { ...base, space: "books" } as const;
  const audio = { ...books, shelf: "audiobooks" } as const;
  for (const selection of [books, audio])
    expect(titleFields(selection, {}, "US")).toContainEqual(
      expect.objectContaining({ key: "archive", type: "toggle" }),
    );
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json([{ id: 5, name: "Example" }]))
    .mockResolvedValueOnce(Response.json({ response: { numFound: 0, docs: [] } }));
  const chart = await browseTitles({ ...audio, filters: {} }, 1, {}, "US", signal, vi.fn());
  expect(chart.items[0]).toMatchObject({ id: "appleaudio-US-5" });
  expect(fetcher.mock.calls[0][0]).toContain("chart=1");
  await browseTitles({ ...audio, filters: { archive: "1" } }, 1, {}, "US", signal, vi.fn());
  expect(fetcher.mock.calls[1][0]).toContain("librivoxaudio");
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it("uses the Magazine Rack directly for periodicals", async () => {
  const selection = {
    ...base,
    space: "books",
    shelf: "periodicals",
    query: "Science",
    searchBy: "title",
  } as const;
  expect(titleFields(selection, {}, "US").some((field) => field.key === "archive")).toBe(false);
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ response: { docs: [], numFound: 0 } }));
  await browseTitles({ ...selection, filters: {} }, 1, {}, "US", signal, vi.fn());
  const params = new URL(fetcher.mock.calls[0][0] as string).searchParams;
  expect(params.get("q")).toContain("collection:magazine_rack");
  expect(params.get("q")).toContain('title:"Science"');
});
