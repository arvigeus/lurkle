// Radio stations from Radio Browser. The directory lists one entry per stream,
// so variants of a station merge into one row with several qualities.
import { getJson } from "../lib/http";
import { regionCode } from "../lib/regions";
import { joinInfo } from "../lib/text";
import { secure, webLink } from "../lib/url";
import type { Broadcast, Stream } from "../media";
import { PAGE_SIZE, type Filters, type Page } from "./types";

const API = "https://de1.api.radio-browser.info/json/";
/** The country filter's value for stations without a country. */
export const NO_COUNTRY = "none";

interface Station {
  stationuuid: string;
  name?: string;
  url?: string;
  url_resolved?: string;
  homepage?: string;
  favicon?: string;
  country?: string;
  countrycode?: string;
  language?: string;
  tags?: string;
  codec?: string;
  bitrate?: number;
  hls?: number;
}

/** Stations with the same name and site in one country are variants of one station. */
export function stationGroup(x: Station): string | undefined {
  const url = streamUrl(x);
  const name = x.name?.trim();
  if (!url || !name) return;
  const site = webLink(x.homepage) ?? webLink(x.favicon) ?? url;
  const host = new URL(site).hostname.replace(/^www\./, "");
  const normalized = name
    .toLowerCase()
    .replace(/['’‘"`]/g, "")
    .replace(/&/g, " and ")
    .replace(/[\p{P}\s]+/gu, " ")
    .trim();
  return [x.countrycode || x.country, normalized, host].join("|");
}

/** HTTPS where the directory has it. An HTTP stream still opens in another player. */
const streamUrl = (x: Station) =>
  secure(x.url_resolved) ?? secure(x.url) ?? webLink(x.url_resolved) ?? webLink(x.url);

export function station(x: Station): Broadcast | undefined {
  const url = streamUrl(x);
  const group = stationGroup(x);
  const name = x.name?.trim();
  if (!url || !group || !name || !x.stationuuid) return;
  const country = regionCode(x.countrycode ?? "");
  const tags = x.tags?.split(",").filter(Boolean).slice(0, 3).join(", ");
  const bitrate = Number(x.bitrate) || 0;
  return {
    kind: "broadcast",
    space: "radio",
    // The group, not the entry: a favorite stays the same station across variants.
    id: group,
    name,
    country: country || undefined,
    // Without a code the country's name stays in the text.
    details: [!country && x.country, x.language, tags].filter(Boolean).join(" / "),
    art: x.favicon,
    link: webLink(x.homepage),
    streams: [
      {
        url,
        label:
          joinInfo(
            x.codec?.toUpperCase(),
            bitrate > 0 && bitrate + " kbps",
            url.startsWith("http:") && "HTTP",
          ) || "Stream",
        hls: !!x.hls,
      },
    ],
  };
}

const bitrateOf = (label: string) => Number(/(\d+) kbps/.exec(label)?.[1] ?? 0);
/** HTTPS streams first, as only they play in the page; then the best bitrate. */
const streamOrder = (a: Stream, b: Stream) =>
  Number(a.url.startsWith("http:")) - Number(b.url.startsWith("http:")) ||
  bitrateOf(b.label) - bitrateOf(a.label);

/** A list with a variant folded into its station, or undefined when the station isn't in it. */
export function absorbStation(items: Broadcast[], variant: Broadcast): Broadcast[] | undefined {
  const index = items.findIndex((x) => x.id === variant.id);
  if (index < 0) return;
  const existing = items[index];
  const stream = variant.streams[0];
  if (!stream || existing.streams.some((s) => s.url === stream.url || s.label === stream.label))
    return items;
  const merged: Broadcast = {
    ...existing,
    art: secure(existing.art) ? existing.art : variant.art,
    streams: [...existing.streams, stream].sort(streamOrder),
  };
  return items.with(index, merged);
}

export async function browseStations(
  query: string,
  page: number,
  f: Filters,
  signal: AbortSignal,
): Promise<Page<Broadcast>> {
  const params = new URLSearchParams({
    name: query,
    offset: String((page - 1) * PAGE_SIZE),
    limit: String(PAGE_SIZE + 1),
    order: "clickcount",
    reverse: "true",
    hidebroken: "true",
  });
  // An empty countrycode matches the stations without a country.
  if (f.country) params.set("countrycode", f.country === NO_COUNTRY ? "" : f.country.toUpperCase());
  if (f.tag) params.set("tagList", f.tag);
  const rows = await getJson<Station[]>(API + "stations/search?" + params, { signal });
  return {
    items: rows.slice(0, PAGE_SIZE).flatMap((x) => station(x) ?? []),
    next: rows.length > PAGE_SIZE ? page + 1 : undefined,
  };
}

/** Genre names for the filter's suggestions, most used first. */
export async function stationTags(signal: AbortSignal): Promise<string[]> {
  const rows = await getJson<{ name: string }[]>(
    API + "tags?order=stationcount&reverse=true&hidebroken=true&limit=2000",
    { signal },
  );
  return rows.map((x) => x.name);
}
