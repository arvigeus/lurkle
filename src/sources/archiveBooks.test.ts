import { afterEach, expect, it, vi } from "vite-plus/test";
import * as v from "valibot";
import { Favorite } from "../schemas";
import { archiveBookId } from "../lib/bookIds";
import { providerSpaceOf, templateValues } from "../providers/title";
import { browseArchiveBooks, archiveDetails } from "./archiveBooks";

afterEach(() => vi.unstubAllGlobals());

it.each(["audiobooks", "comics", "periodicals"] as const)(
  "keeps %s searchable and restorable",
  async (shelf) => {
    const doc = {
      identifier: "example.1",
      title: "Example",
      creator: ["One", "Two"],
      description: "<p>Summary</p>",
    };
    const fetcher = vi.fn(async (_url: string) =>
      Response.json({ response: { numFound: 55, docs: [doc] } }),
    );
    vi.stubGlobal("fetch", fetcher);
    const signal = new AbortController().signal;
    const page = await browseArchiveBooks(shelf, "One", 2, { minYear: "1900" }, signal, "creator");
    const params = new URL(fetcher.mock.calls[0][0]).searchParams;
    expect(params.get("q")).toContain(
      "collection:" +
        { comics: "comics", audiobooks: "librivoxaudio", periodicals: "magazine_rack" }[shelf],
    );
    expect(params.get("q")).toContain('creator:"One" AND year:[1900 TO *]');
    expect(page.next).toBe(3);
    const item = page.items[0];
    expect(v.is(Favorite, item)).toBe(true);
    expect(item.reader).toBe("https://archive.org/details/example.1");
    expect(providerSpaceOf(item)).toBe(shelf);
    expect(templateValues(item, {}, {}).id).toBe(doc.identifier);
    const details = await archiveDetails(archiveBookId(item.id)!, signal);
    expect(details?.book).toEqual(item);
    expect(details?.overview).toBe("Summary");
    expect(archiveBookId(shelf + "-../bad")).toBeUndefined();
  },
);
