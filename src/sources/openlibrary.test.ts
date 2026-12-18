import { expect, it, vi } from "vite-plus/test";
import { bookIds, otherEditionIds } from "./openlibrary";

const work = {
  key: "/works/OL1W",
  title: "Test",
  isbn: ["0-8044-2957-x", "9780140328722", "978 0140328721"],
  ia: ["bwb_test", "test_librivox", "../test", "scan.1"],
  id_project_gutenberg: ["bad", "42"],
  id_standard_ebooks: ["../test", "author/title"],
};

it("prefers a valid ISBN-13 and filters provider identifiers", () => {
  expect(bookIds(work)).toEqual({
    isbn: "9780140328721",
    archiveId: "scan.1",
    gutenbergId: "42",
    standardEbooksId: "author/title",
  });
  expect(bookIds({ ...work, isbn: ["0804429571", "9780140328722"] }).isbn).toBeUndefined();
});

it("keeps the first ISBN and scan but checks later matching editions for reading IDs", () => {
  const record = {
    ...work,
    editions: {
      docs: [
        { language: ["eng"], ia: ["english"] },
        { language: ["fra"], isbn: ["0-8044-2957-x"], ia: ["french"] },
        { language: ["fra"], id_project_gutenberg: ["1"] },
      ],
    },
  };
  expect(bookIds(record, "FRA")).toEqual({
    isbn: "080442957X",
    archiveId: "french",
    gutenbergId: "1",
  });
  expect(bookIds(record, "deu")).toEqual({});
  expect(bookIds(record)).toMatchObject({ archiveId: "english", gutenbergId: "42" });
});

it("queries only missing providers and rejects other languages and work-level IDs", async () => {
  const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json({
      docs: [
        {
          ...work,
          editions: { docs: [{ language: ["eng"], id_project_gutenberg: ["1342"] }] },
        },
      ],
    }),
  );
  try {
    const book = {
      kind: "book",
      space: "books",
      name: "Test",
      id: "OL1W",
      language: "fre",
      standardEbooksId: "a/b",
    } as const;
    const ids = await otherEditionIds(book, new AbortController().signal);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(new URL(fetcher.mock.calls[0][0] as string).searchParams.get("q")).toBe(
      "key:/works/OL1W AND language:fre AND id_project_gutenberg:*",
    );
    expect(ids).toEqual({});
  } finally {
    fetcher.mockRestore();
  }
});

it("keeps a matching edition when the other provider lookup fails", async () => {
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(
      Response.json({
        docs: [
          {
            ...work,
            editions: { docs: [{ language: ["eng"], id_standard_ebooks: ["actual/edition"] }] },
          },
        ],
      }),
    );
  try {
    const book = {
      kind: "book",
      space: "books",
      name: "Test",
      id: "OL1W",
      language: "ENG",
    } as const;
    expect(await otherEditionIds(book, new AbortController().signal)).toEqual({
      standardEbooksId: "actual/edition",
    });
  } finally {
    fetcher.mockRestore();
  }
});
