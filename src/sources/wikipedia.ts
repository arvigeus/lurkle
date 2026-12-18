// The plot section of a film's or series' English Wikipedia article.
import { getJson } from "../lib/http";
import { normalizeName, plainText } from "../lib/text";

const API = "https://en.wikipedia.org/w/api.php?origin=*&format=json&formatversion=2&";

async function pageFromWikidata(id: string, signal: AbortSignal) {
  const data = await getJson<{
    entities?: Record<string, { sitelinks?: { enwiki?: { title: string } } }>;
  }>(
    "https://www.wikidata.org/w/api.php?origin=*&format=json&action=wbgetentities&props=sitelinks&sitefilter=enwiki&ids=" +
      encodeURIComponent(id),
    { signal },
  );
  return data.entities?.[id]?.sitelinks?.enwiki?.title;
}

/** The first result whose title is the name, optionally followed by a year or "film". */
async function pageFromSearch(
  name: string,
  year: string | undefined,
  hint: string,
  signal: AbortSignal,
) {
  const { query } = await getJson<{ query?: { search?: { title: string }[] } }>(
    API +
      "action=query&list=search&srlimit=8&srsearch=" +
      encodeURIComponent([name, year, hint].filter(Boolean).join(" ")),
    { signal },
  );
  const wanted = normalizeName(name);
  return query?.search?.find((r) => normalizeName(r.title.replace(/\s*\([^)]*\)$/, "")) === wanted)
    ?.title;
}

const PLOT_HEADING = /^(?:plot|story|synopsis|premise|plot summary|summary)$/i;

/** Text of the plot section, or undefined when the article has none. */
export async function wikipediaPlot(
  title: { name: string; year?: string; wikidata?: string; anime: boolean; series: boolean },
  signal: AbortSignal,
): Promise<{ text: string; link: string } | undefined> {
  const page =
    (title.wikidata && (await pageFromWikidata(title.wikidata, signal))) ||
    (await pageFromSearch(
      title.name,
      title.year,
      title.anime ? "anime" : title.series ? "TV series" : "film",
      signal,
    ));
  if (!page) return;
  const { parse } = await getJson<{ parse?: { sections: { index: string; line: string }[] } }>(
    API + "action=parse&prop=sections&redirects=1&page=" + encodeURIComponent(page),
    { signal },
  );
  const section = parse?.sections.find((s) => PLOT_HEADING.test(plainText(s.line) ?? ""));
  if (!section) return;
  const content = await getJson<{ parse?: { text: string } }>(
    API +
      "action=parse&prop=text&disableeditsection=1&redirects=1&section=" +
      section.index +
      "&page=" +
      encodeURIComponent(page),
    { signal },
  );
  const text = articleText(content.parse?.text ?? "");
  return text
    ? {
        text,
        link: "https://en.wikipedia.org/wiki/" + encodeURIComponent(page.replaceAll(" ", "_")),
      }
    : undefined;
}

/** Paragraph text of rendered article HTML, without references, tables or headings. */
export function articleText(html: string): string {
  const cleaned = html
    .replace(/<(sup|table|style|h\d)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/p>/gi, "\n\n");
  return (plainText(cleaned) ?? "").replace(/\n{3,}/g, "\n\n").trim();
}
