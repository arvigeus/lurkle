import { secure, siteName } from "../lib/url";
import { getJson, ServiceError } from "../lib/http";
import type { Volume } from "./reading";

interface Chapter {
  external?: string;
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
  const releases = new Map<string, Volume>();
  for (let offset = 0; ; offset += 500) {
    const feed = await lookup<{ chapters: Chapter[]; more: boolean }>(
      { series, offset: String(offset) },
      signal,
    );
    for (const chapter of feed.chapters) {
      const { volume, number, title, count, id } = chapter;
      const key = number ? [volume, number].join(":") : id;
      const external = secure(chapter.external);
      if (chapter.external && !external) continue;
      const previous = releases.get(key);
      if (previous && !previous.external && !external && previous.chapter !== id) {
        (previous.alternatives ??= []).push(id);
      }
      if (previous && (!previous.external || external)) continue;
      const name =
        [volume && "Vol. " + volume, number && "Ch. " + number, title]
          .filter(Boolean)
          .join(" · ") || "One-shot";
      releases.set(key, {
        name,
        count,
        chapter: id,
        chapterNumber: number && /^\d+(?:\.\d+)?$/.test(number) ? Number(number) : undefined,
        ...(external ? { external, description: "Opens on " + siteName(external) } : {}),
      });
    }
    if (!feed.more) break;
  }
  const volumes = [...releases.values()];
  if (!volumes.length)
    throw new ServiceError(
      "No English chapters are listed on MangaDex for this title. Try Reading options.",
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

export async function releasePages(chapter: string, alternatives: string[], signal: AbortSignal) {
  const ids = [...new Set([chapter, ...alternatives])].slice(0, 3);
  for (const id of ids) {
    signal.throwIfAborted();
    try {
      const pages = await chapterPages(id, signal);
      return {
        image: (page: number) => pages[page - 1],
        count: pages.length,
        origin: "https://mangadex.org/chapter/" + id,
      };
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof ServiceError && error.status === 429) throw error;
      if (id === ids.at(-1)) throw error;
    }
  }
  throw new ServiceError("No readable releases.");
}
