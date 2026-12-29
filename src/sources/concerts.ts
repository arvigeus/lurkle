import { getJson } from "../lib/http";
import { joinInfo } from "../lib/text";
import type { Concert } from "../media";
import type { Page } from "./types";

interface ShowDoc {
  identifier: string;
  title: string;
  venue?: string | string[];
  coverage?: string | string[];
  date?: string;
}
export async function concerts(
  query: string,
  page: number,
  signal: AbortSignal,
): Promise<Page<Concert>> {
  const terms = query
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  const params = new URLSearchParams({
    q: [
      "collection:etree",
      "mediatype:etree",
      ...terms.map(
        (term) =>
          "(" +
          ["creator", "title", "venue", "coverage"]
            .map((field) => field + ':"' + term + '"')
            .join(" OR ") +
          ")",
      ),
    ].join(" AND "),
    "fl[]": "identifier,title,venue,coverage,date",
    "sort[]": "downloads desc",
    rows: "30",
    page: String(page),
    output: "json",
  });
  const { response } = await getJson<{ response: { numFound: number; docs: ShowDoc[] } }>(
    "https://archive.org/advancedsearch.php?" + params,
    { signal },
  );
  return {
    items: response.docs
      .filter((d) => d.title && /^[\w-][\w.-]*$/.test(d.identifier))
      .map((d) => ({
        kind: "concert",
        space: "music",
        id: "archive-" + d.identifier,
        name: d.title,
        artist: joinInfo(d.date?.slice(0, 10), String(d.venue ?? ""), String(d.coverage ?? "")),
        parts: [{ name: "", url: "https://archive.org/details/" + d.identifier }],
      })),
    next: page * 30 < response.numFound ? page + 1 : undefined,
  };
}
