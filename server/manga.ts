import { secure } from "../src/lib/secure";
import { errorResponse, privateJson, sharedJson, PublicError } from "./respond";

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
interface Series {
  id: string;
  attributes: { links?: { al?: string } };
}
interface Chapter {
  id: string;
  attributes: {
    chapter: string | null;
    volume: string | null;
    title: string | null;
    pages: number;
    externalUrl?: string;
    translatedLanguage: string;
  };
}
interface Feed<T> {
  data: T[];
  total: number;
}
async function mangaDex<T>(path: string, params: URLSearchParams) {
  const result = await fetch("https://api.mangadex.org/" + path + "?" + params, {
    headers: { "User-Agent": "Lurkle/1.0 (https://github.com/arvigeus/lurkle)" },
    signal: AbortSignal.timeout(15000),
  });
  if (!result.ok)
    throw new PublicError(
      result.status === 429 ? 429 : 502,
      "MangaDex couldn’t load this request.",
    );
  return result.json<T>();
}

export async function handleManga(request: Request) {
  const params = new URL(request.url).searchParams;
  const chapter = params.get("chapter");
  const series = params.get("series");
  const title = params.get("title")?.trim();
  const id = params.get("anilist");
  try {
    if (chapter) {
      if (!uuid.test(chapter)) return privateJson({ error: "Invalid chapter." }, 400);
      const manifest = await mangaDex<{
        baseUrl: string;
        chapter: { hash: string; data: string[] };
      }>("at-home/server/" + chapter, new URLSearchParams({ forcePort443: "true" }));
      // Temporary delivery hosts are assigned per chapter. Pages go directly to the reader.
      return privateJson(manifest);
    }
    if (series) {
      const offset = Number(params.get("offset"));
      if (
        !uuid.test(series) ||
        !Number.isInteger(offset) ||
        offset < 0 ||
        offset > 9500 ||
        offset % 500 !== 0
      )
        return privateJson({ error: "Invalid chapter list." }, 400);
      const query = new URLSearchParams({
        "translatedLanguage[]": "en",
        limit: "500",
        offset: String(offset),
        "order[volume]": "asc",
        "order[chapter]": "asc",
        includeExternalUrl: "1",
      });
      const feed = await mangaDex<Feed<Chapter>>("manga/" + series + "/feed", query);
      const chapters = feed.data.flatMap(({ id, attributes: a }) => {
        if (a.translatedLanguage !== "en" || !uuid.test(id)) return [];
        const external = secure(a.externalUrl);
        if (a.externalUrl ? !external : !(a.pages > 0)) return [];
        return [
          { id, number: a.chapter, volume: a.volume, title: a.title, count: a.pages, external },
        ];
      });
      return sharedJson({ chapters, more: offset + 500 < Math.min(feed.total, 10000) }, 300);
    }
    if (!title || title.length > 350 || !id || !/^\d{1,12}$/.test(id))
      return privateJson({ error: "Invalid title." }, 400);
    const results = await mangaDex<Feed<Series>>(
      "manga",
      new URLSearchParams({ title, limit: "30" }),
    );
    const match = results.data.find((row) => String(row.attributes.links?.al) === id);
    return sharedJson({ series: match?.id ?? null }, 3600);
  } catch (error) {
    return errorResponse(error, "MangaDex");
  }
}
