import { plainText } from "../lib/text";
export interface Programme {
  start: number;
  stop: number;
  title: string;
  subtitle?: string;
  description?: string;
}
export type Guide = Map<string, Programme[]>;

// XMLTV assumes UTC when the zone is omitted.
export function xmlTime(value: string) {
  const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?(?:\s*([+-])(\d\d)(\d\d)|\s*Z)?$/.exec(value);
  if (!m) return NaN;
  const [, year, month, day, hour, minute, second = "00", sign = "+", oh = "00", om = "00"] = m;
  return Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}${sign}${oh}:${om}`);
}
const clean = (value?: string) => plainText(value?.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"));
function add(guide: Guide, block: string, now: number) {
  const header = /<programme\s+([^>]+)>/.exec(block)?.[1];
  if (!header) return;
  const id = /\bchannel=["']([^"']+)["']/.exec(header)?.[1];
  // Kanya also carries provider-specific IDs that cannot identify an iptv-org stream.
  if (!id || !id.includes(".")) return;
  const stop = xmlTime(/\bstop=["']([^"']+)/.exec(header)?.[1] ?? "");
  if (!(stop > now)) return;
  const start = xmlTime(/\bstart=["']([^"']+)/.exec(header)?.[1] ?? "");
  if (!(start < stop)) return;
  const title = clean(/<title\b[^>]*>([\s\S]*?)<\/title>/.exec(block)?.[1]);
  if (!title) return;
  const subtitle = clean(/<sub-title\b[^>]*>([\s\S]*?)<\/sub-title>/.exec(block)?.[1]);
  const description = clean(/<desc\b[^>]*>([\s\S]*?)<\/desc>/.exec(block)?.[1]);
  const rows = guide.get(id) ?? [];
  rows.push({ start, stop, title, subtitle, description });
  guide.set(id, rows);
}
// Both publishers emit complete, non-nested programme elements. Scan incrementally
// without building a DOM or resolving any external XML entities.
export async function readGuide(body: ReadableStream<Uint8Array<ArrayBuffer>>, now: number) {
  const reader = body
    .pipeThrough(new DecompressionStream("gzip"))
    .pipeThrough(new TextDecoderStream())
    .getReader();
  const guide: Guide = new Map();
  let pending = "",
    size = 0,
    last = performance.now();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 100_000_000) throw new Error("Guide too large");
      const blocks = (pending + value).split("</programme>");
      pending = blocks.pop() ?? "";
      if (pending.length > 2_000_000) throw new Error("Invalid guide");
      for (const block of blocks) add(guide, block, now);
      if (performance.now() - last > 8) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        last = performance.now();
      }
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
  if (!pending.includes("</tv>")) throw new Error("Incomplete guide");
  for (const [id, rows] of guide) {
    rows.sort((a, b) => a.start - b.start);
    guide.set(
      id,
      rows.filter((row, i) => row.start !== rows[i - 1]?.start),
    );
  }
  return guide;
}

export function schedule(
  guides: readonly Guide[],
  channel: string,
  feed: string | undefined,
  now: number,
) {
  for (const guide of guides) {
    const rows = (feed && guide.get(channel + "@" + feed)) || guide.get(channel);
    if (rows?.some((row) => row.stop > now)) return rows;
  }
}
