import { getJson, ServiceError } from "../lib/http";
import { validRecording } from "../lib/recording";
import { plainText } from "../lib/text";
import type { Recording } from "../media";

interface Sound {
  id: number;
  name: string;
  username: string;
  duration: number;
  license: string;
  previews?: Record<string, string>;
}
export async function freesound(query: string, key: string, signal: AbortSignal) {
  const params = new URLSearchParams({
    query,
    page_size: "24",
    fields: "id,name,username,duration,license,previews",
    filter: 'duration:[3 TO 180] license:"Creative Commons 0"',
  });
  const data = await getJson<{ results: Sound[] }>(
    "https://freesound.org/apiv2/search/?" + params,
    { signal, secret: true, headers: { Authorization: "Token " + key } },
  );
  return data.results
    .map((s): Recording => ({
      source: "freesound",
      id: s.id,
      name: s.name,
      artist: s.username,
      duration: s.duration,
      license:
        /^(Creative Commons 0|CC0|https?:\/\/creativecommons.org\/publicdomain\/zero\/1.0\/?)$/.test(
          s.license,
        )
          ? "CC0"
          : "",
      url: s.previews?.["preview-hq-mp3"] ?? "",
    }))
    .filter(validRecording);
}

interface FilePage {
  title: string;
  pageid: number;
  index: number;
  imageinfo?: {
    url: string;
    duration: number;
    size: number;
    extmetadata?: Record<string, { value: string }>;
  }[];
}
export async function commons(query: string, signal: AbortSignal) {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    origin: "*",
    generator: "search",
    gsrsearch: "filetype:audio " + query + " -intitle:LL",
    gsrnamespace: "6",
    gsrlimit: "30",
    prop: "imageinfo",
    iiprop: "url|extmetadata|size|mime",
    iiextmetadatafilter: "LicenseShortName|Artist",
  });
  const data = await getJson<{ error?: unknown; query?: { pages: Record<string, FilePage> } }>(
    "https://commons.wikimedia.org/w/api.php?" + params,
    { signal },
  );
  if (data.error) throw new ServiceError("Wikimedia Commons couldn’t complete this search.");
  return Object.values(data.query?.pages ?? {})
    .sort((a, b) => a.index - b.index)
    .flatMap((page): Recording[] => {
      const info = page.imageinfo?.[0];
      if (!info || info.size > 16_000_000) return [];
      return [
        {
          source: "commons",
          id: page.pageid,
          name: page.title.replace(/^File:|\.\w+$/g, ""),
          duration: info.duration,
          url: info.url.split("?")[0],
          artist: plainText(info.extmetadata?.Artist?.value) ?? "",
          license: info.extmetadata?.LicenseShortName?.value ?? "",
        },
      ];
    })
    .filter(validRecording);
}
