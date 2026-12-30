import { expect, it } from "vite-plus/test";
import type { Book } from "../media";
import type { Provider } from "./provider";
import {
  builtinSearch,
  gapProvider,
  duplicatesReader,
  readingPartUrl,
  readingProviderName,
} from "./reading";
const manga: Book = { kind: "book", space: "books", id: "manga-1", name: "Example & Co" };
const dex: Provider = {
  mode: "link",
  space: "manga",
  name: "MangaDex",
  url: "https://mangadex.org/titles?q={title}",
};
const comic: Book = {
  ...manga,
  id: "comics-example",
  name: "Example",
  reader: "https://archive.org/details/example",
};
it("prefers the built-in reader for matching catalog links", () => {
  expect(readingProviderName(manga)).toBe("MangaDex");
  expect(duplicatesReader(manga, dex)).toBe(true);
  expect(duplicatesReader(manga, { ...dex, url: "https://example.org/{title}" })).toBe(false);
  expect(
    duplicatesReader(comic, {
      ...dex,
      space: "comics",
      url: "https://archive.org/search?query={title}",
    }),
  ).toBe(true);
});
it("includes the selected chapter in provider searches", () => {
  const url = readingPartUrl(
    manga,
    { ...dex, url: "https://weebcentral.com/search?text={title}" },
    "Ch. 3",
  );
  expect(new URL(readingPartUrl(manga, dex, "")).searchParams.get("q")).toBe(manga.name);
  expect(new URL(url).searchParams.get("text")).toBe("Example & Co Ch. 3");
});
it("avoids repeating comic titles and leaves direct links intact", () => {
  const provider: Provider = { ...dex, space: "comics", url: "https://example.org/?s={title}" };
  expect(new URL(readingPartUrl(comic, provider, "Example 2")).searchParams.get("s")).toBe(
    "Example 2",
  );
  expect(
    readingPartUrl(comic, { ...provider, url: "https://example.org/{title}" }, "Example 2"),
  ).toBe("https://example.org/Example");
});

it("searches gaps with the preferred usable service or a fallback", () => {
  const web = { ...dex, name: "Web", url: "https://example.org/search?text={title}" };
  const alt = { ...web, name: "Alt", url: "https://other.org/?q={title}" };
  const broken = { ...web, url: "https://example.org/{isbn}?q={title}" };
  expect(gapProvider(manga, [web, alt], alt)).toBe(alt);
  expect(gapProvider(manga, [dex, broken, web])).toBe(web);
  const fallback = gapProvider(comic, [dex, web]);
  expect(new URL(readingPartUrl(comic, fallback, "Issue 2")).searchParams.get("query")).toBe(
    "Example Issue 2",
  );
});

it("distinguishes automatic gap searches from explicit built-in selections", () => {
  const web = { ...dex, name: "Web", url: "https://example.org/search?text={title}" };
  expect(gapProvider(manga, [dex, web])).toBe(web);
  expect(gapProvider(manga, [dex, web], builtinSearch(manga))).toEqual(dex);
  expect(gapProvider(comic, [], builtinSearch(comic)).name).toBe("Internet Archive");
  expect(builtinSearch({ ...comic, id: "subscription-example" })).toBeUndefined();
});
