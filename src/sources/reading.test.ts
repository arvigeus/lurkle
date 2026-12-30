import { expect, it, vi, afterEach } from "vite-plus/test";
import { scanLabel, readingSources, scanVolumes, textPages, loadReading } from "./reading";
import type { Book } from "../media";
const book: Book = { kind: "book", space: "books", id: "OL42W", name: "Test" };
afterEach(() => vi.unstubAllGlobals());
it("only offers the reader for public books and comics", () => {
  expect(readingSources({ ...book, archiveId: "loan" })).toEqual([]);
  expect(readingSources({ ...book, id: "audiobooks-test" })).toEqual([]);
  expect(readingSources({ ...book, id: "comics-test" })).toEqual([{ kind: "scan", id: "test" }]);
  expect(
    readingSources({ ...book, reader: "https://archive.org/embed/scan" }, "1342").map(
      (s) => s.kind,
    ),
  ).toEqual(["scan", "text"]);
});
it("prefers the saved edition over changing search rankings", async () => {
  const fetcher = vi.fn(async (url: string) =>
    Response.json(
      url.includes("advancedsearch")
        ? { response: { docs: [{ identifier: "other" }, { identifier: "saved" }] } }
        : { metadata: { imagecount: "123" }, files: [] },
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  const result = await loadReading(
    { kind: "scan", id: "default", work: book.id },
    new AbortController().signal,
    "saved",
  );
  expect(result.edition).toBe("saved");
  expect(result.volumes[0].image?.(1)).toContain("/saved/page/n0_");
});
it("orders volumes naturally and preserves punctuation in the page URL", () => {
  const volumes = scanVolumes("test", {
    metadata: {},
    server: "ia1.us.archive.org",
    dir: "/1/items/test",
    files: [
      { name: "Vol. 10_jp2.zip", filecount: "23" },
      { name: "Vol. 2_jp2.zip", filecount: "54", description: "Winter issue" },
      { name: "hidden_jp2.zip", filecount: "21", private: true },
    ],
  });
  expect(volumes.map((v) => v.count)).toEqual([54, 23]);
  const cover = new URL(volumes[0].cover!);
  expect(cover.searchParams.get("subPrefix")).toBe("Vol. 2");
  expect(cover.searchParams.get("page")).toBe("n0_w180.jpg");
  expect(volumes[0].description).toBe("Winter issue");
  const url = new URL(volumes[0].image!(2));
  expect(url.searchParams.get("subPrefix")).toBe("Vol. 2");
  expect(url.searchParams.get("page")).toMatch(/^n1_/);
});
it("does not use restricted scans", () => {
  expect(
    scanVolumes("test", {
      metadata: { "access-restricted-item": "true", imagecount: "15" },
      files: [],
    }),
  ).toEqual([]);
  expect(
    scanVolumes("test", {
      metadata: { imagecount: "15" },
      files: [{ name: "private_jp2.zip", private: true }],
    }),
  ).toEqual([]);
});
it("paginates long paragraphs and normalizes line endings", () => {
  const text = "First line\r\nsecond line.\r\n\r\n" + "x".repeat(4000);
  const pages = textPages(text);
  expect(pages[0]).toBe("First line second line.");
  expect(pages.slice(1).join("")).toBe("x".repeat(4000));
  expect(pages.every((p) => p.length <= 1800)).toBe(true);
});

it("formats issue names without losing distinctive folder names", () => {
  expect(scanLabel("AmigaComputing/AmigaComputing001-Jun88")).toBe("Amiga Computing 001 – Jun 88");
  expect(scanLabel("1992/Issue_03")).toBe("1992 · Issue 03");
  expect(scanLabel("OMNI 1980-01")).toBe("OMNI 1980-01");
});
it("cleans comic scan names while preserving volume notation", () => {
  expect(scanLabel("01_Asterix_the_Gaul")).toBe("01 Asterix the Gaul");
  expect(scanLabel("Berserk v01 (2003)")).toBe("Berserk v01 (2003)");
  expect(scanLabel("Invincible, Vol. 1")).toBe("Invincible, Vol. 1");
});
