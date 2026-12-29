import { getJson, ServiceError } from "../lib/http";
import type { Volume } from "./reading";

interface Chapter {
  id: string;
  number: string | null;
  volume: string | null;
  title: string | null;
  count: number;
}
interface Manifest {
  baseUrl: string;
  chapter: { hash: string; data: string[] };
}
const lookup = <T>(params: Record<string, string>, signal: AbortSignal) =>
  getJson<T>("/api/manga?" + new URLSearchParams(params), { signal });

export async function mangaVolumes(
  id: string,
  title: string,
  alternate: string | undefined,
  signal: AbortSignal,
) {
  let series: string | null = null;
  for (const name of new Set([title, alternate])) {
    if (!name) continue;
    series = (await lookup<{ series: string | null }>({ anilist: id, title: name }, signal)).series;
    if (series) break;
  }
  if (!series)
    throw new ServiceError(
      "No matching MangaDex title found. Try another provider in Reading options.",
    );
  const volumes: Volume[] = [];
  const seen = new Set<string>();
  for (let offset = 0; ; offset += 500) {
    const feed = await lookup<{ chapters: Chapter[]; more: boolean }>(
      { series, offset: String(offset) },
      signal,
    );
    for (const chapter of feed.chapters) {
      const { volume, number, title, count, id } = chapter;
      const key = number ? [volume, number].join(":") : id;
      if (seen.has(key)) continue;
      seen.add(key);
      const name =
        [volume && "Vol. " + volume, number && "Ch. " + number, title]
          .filter(Boolean)
          .join(" · ") || "One-shot";
      volumes.push({ name, count, chapter: id });
    }
    if (!feed.more) break;
  }
  if (!volumes.length)
    throw new ServiceError(
      "No English chapters are hosted on MangaDex for this title. Try Reading options.",
    );
  return { edition: series, volumes };
}

export async function chapterPages(chapter: string, signal: AbortSignal) {
  const {
    baseUrl,
    chapter: { hash, data },
  } = await lookup<Manifest>({ chapter }, signal);
  const url = new URL(baseUrl);
  if (
    url.protocol !== "https:" ||
    !/(^|\.)mangadex\.(network|org)$/i.test(url.hostname) ||
    url.username ||
    url.password ||
    !data.length ||
    !/^\w+$/.test(hash)
  )
    throw new ServiceError("MangaDex didn’t return readable pages.");
  return data.map((file) => baseUrl + "/data/" + hash + "/" + encodeURIComponent(file));
}
