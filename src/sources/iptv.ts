// Television channels from the public iptv-org datasets. The build joins them
// into /channels.json; when that file is missing, the browser joins them itself.
import { getJson } from "../lib/http";
import { regionCode, regionName } from "../lib/regions";
import { joinInfo } from "../lib/text";
import { secure, webLink } from "../lib/url";
import type { Broadcast } from "../media";
import { paginate, type Filters, type Page } from "./types";
import { NO_COUNTRY } from "./radiobrowser";

/** One channel, as /channels.json holds it. */
export interface Channel {
  id: string;
  name: string;
  /** ISO code, or "" for channels without a country. */
  country: string;
  categories: string[];
  languages: string[];
  art?: string;
  link?: string;
  streams: { url: string; label: string }[];
}

interface RawChannel {
  id: string;
  name?: string;
  country?: string;
  categories?: string[];
  is_nsfw?: boolean;
  closed?: string | null;
  website?: string | null;
}
interface RawStream {
  channel?: string | null;
  feed?: string | null;
  title?: string;
  url: string;
  referrer?: string | null;
  user_agent?: string | null;
  quality?: string | null;
  labels?: string[];
}
interface RawFeed {
  channel: string;
  id: string;
  name?: string;
  is_main?: boolean;
  languages?: string[];
}
interface RawLogo {
  channel: string;
  feed?: string | null;
  url: string;
  format?: string | null;
  in_use?: boolean;
}

const API = "https://iptv-org.github.io/api/";

/**
 * One row per channel. Skips blocked, adult and closed channels, and streams that
 * need headers a browser can't send.
 */
export async function joinChannels(signal: AbortSignal): Promise<Channel[]> {
  const dataset = <T>(name: string) =>
    getJson<T[]>(API + name + ".json", { signal, timeout: 90000 });
  const [channels, streams, blocked, feeds, logos] = await Promise.all([
    dataset<RawChannel>("channels"),
    dataset<RawStream>("streams"),
    dataset<{ channel: string }>("blocklist"),
    dataset<RawFeed>("feeds"),
    dataset<RawLogo>("logos"),
  ]);
  const skip = new Set(blocked.map((x) => x.channel));
  const metadata = new Map(channels.map((x) => [x.id, x]));
  const feedById = new Map<string, RawFeed>();
  const mainFeed = new Map<string, RawFeed>();
  for (const feed of feeds) {
    feedById.set(feed.channel + "/" + feed.id, feed);
    if (feed.is_main) mainFeed.set(feed.channel, feed);
  }
  // PNG logos of the main feed first.
  const images = new Map<string, { rank: number; url: string }>();
  for (const logo of logos) {
    const url = secure(logo.url);
    if (
      logo.in_use === false ||
      !url ||
      (logo.feed && logo.feed !== mainFeed.get(logo.channel)?.id)
    )
      continue;
    const rank = (logo.feed ? 2 : 0) + (logo.format === "PNG" ? 0 : 1);
    const current = images.get(logo.channel);
    if (!current || rank < current.rank) images.set(logo.channel, { rank, url });
  }

  const rows = new Map<string, Channel & { ranks: number[] }>();
  for (const stream of streams) {
    const c = stream.channel ? metadata.get(stream.channel) : undefined;
    const name = c?.name ?? stream.title;
    const url = webLink(stream.url);
    if (!name || !url || stream.referrer || stream.user_agent) continue;
    if ((stream.channel && skip.has(stream.channel)) || c?.is_nsfw || c?.closed) continue;
    const id = stream.channel ?? "stream:" + url;
    const feed =
      (stream.channel && feedById.get(stream.channel + "/" + stream.feed)) || mainFeed.get(id);
    let row = rows.get(id);
    if (!row) {
      row = {
        id,
        name,
        country: regionCode(c?.country ?? ""),
        categories: c?.categories ?? [],
        languages: [],
        art: images.get(id)?.url,
        link: webLink(c?.website ?? undefined),
        streams: [],
        ranks: [],
      };
      rows.set(id, row);
    }
    for (const code of feed?.languages ?? [])
      if (!row.languages.includes(code)) row.languages.push(code);
    if (row.streams.some((s) => s.url === url)) continue;
    // HTTP streams last, as only HTTPS plays in the page; then geo-blocked ones; then by resolution.
    const http = url.startsWith("http:");
    const labels = stream.labels ?? [];
    row.streams.push({
      url,
      label: joinInfo(stream.quality, feed?.name, ...labels, http && "HTTP") || "Stream",
    });
    row.ranks.push(
      (http ? 1_000_000 : 0) +
        (labels.includes("Geo-blocked") ? 100000 : 0) -
        Number(/\d+/.exec(stream.quality ?? "")?.[0] ?? 0),
    );
  }
  return [...rows.values()]
    .map(({ ranks, streams, ...row }) => ({
      ...row,
      streams: streams
        .map((s, i) => ({ s, rank: ranks[i] ?? 0 }))
        .sort((a, b) => a.rank - b.rank)
        .map(({ s }) => s),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}

const isChannel = (x: unknown): x is Channel =>
  typeof x === "object" &&
  x !== null &&
  "id" in x &&
  typeof x.id === "string" &&
  "name" in x &&
  typeof x.name === "string" &&
  "streams" in x &&
  Array.isArray(x.streams) &&
  x.streams.length > 0;

let directory: Promise<Channel[]> | undefined;

/** The prepared channel list, or the live datasets when it is missing. Loaded once. */
function channelDirectory(signal: AbortSignal): Promise<Channel[]> {
  directory ??= (async () => {
    try {
      const rows = await getJson<unknown>("/channels.json", { signal, timeout: 30000 });
      if (Array.isArray(rows) && rows.length && rows.every(isChannel)) return rows;
    } catch (error) {
      if (signal.aborted) throw error;
    }
    return joinChannels(signal);
  })();
  // A cancelled or failed load is tried again next time.
  directory.catch(() => (directory = undefined));
  return directory;
}

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const languageName = (code: string) => {
  try {
    return languageNames.of(code) ?? code;
  } catch {
    return code;
  }
};
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function channelItem(x: Channel): Broadcast {
  return {
    kind: "broadcast",
    space: "television",
    id: x.id,
    name: x.name,
    country: x.country || undefined,
    details: [...x.languages.map(languageName), ...x.categories.map(capitalize)].join(" / "),
    art: x.art,
    link: x.link,
    streams: x.streams.map((s) => ({ ...s, hls: /\.m3u8(?:$|[?#])/i.test(s.url) })),
  };
}

export const CHANNEL_CATEGORIES = [
  "animation",
  "auto",
  "business",
  "classic",
  "comedy",
  "cooking",
  "culture",
  "documentary",
  "education",
  "entertainment",
  "family",
  "general",
  "kids",
  "legislative",
  "lifestyle",
  "movies",
  "music",
  "news",
  "outdoor",
  "relax",
  "religious",
  "science",
  "series",
  "shop",
  "sports",
  "travel",
  "weather",
];

export async function browseChannels(
  query: string,
  page: number,
  f: Filters,
  signal: AbortSignal,
): Promise<Page<Broadcast>> {
  const rows = await channelDirectory(signal);
  const term = query.toLowerCase();
  const country = f.country === NO_COUNTRY ? "" : f.country?.toUpperCase();
  const matches = rows.filter(
    (x) =>
      (country === undefined || x.country === country) &&
      (!f.language || x.languages.includes(f.language.toLowerCase())) &&
      (!f.category || x.categories.includes(f.category.toLowerCase())) &&
      (!term ||
        [
          x.name,
          x.categories.join(" "),
          x.languages.map(languageName).join(" "),
          regionName(x.country),
        ]
          .join(" ")
          .toLowerCase()
          .includes(term)),
  );
  const result = paginate(matches, page);
  return { items: result.items.map(channelItem), next: result.next };
}

/** Languages that channels use, for the filter: code and English name. */
export async function channelLanguages(signal: AbortSignal) {
  const rows = await channelDirectory(signal);
  const codes = new Set(rows.flatMap((x) => x.languages));
  return [...codes]
    .map((value) => ({ value, label: languageName(value) }))
    .sort((a, b) => a.label.localeCompare(b.label, "en"));
}
