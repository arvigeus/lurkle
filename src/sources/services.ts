// Streaming services that carry a title in the person's region, and subtitles.
import { getJson } from "../lib/http";
import { secure } from "../lib/url";
import type { TmdbWatchRegion } from "./types";

export interface Service {
  name: string;
  /** Subscription, rent, buy, free… */
  type: string;
  url?: string;
  price?: string;
}

const WATCHMODE = "https://api.watchmode.com/v1/";

export async function watchmodeServices(
  imdbId: string,
  region: string,
  key: string,
  signal: AbortSignal,
): Promise<Service[]> {
  const found = await getJson<{ title_results?: { id: number }[] }>(
    WATCHMODE +
      "search/?search_field=imdb_id&search_value=" +
      imdbId +
      "&apiKey=" +
      encodeURIComponent(key),
    { signal, secret: true },
  );
  const id = found.title_results?.[0]?.id;
  if (!id) return [];
  const sources = await getJson<
    {
      name: string;
      type: string;
      region: string;
      web_url?: string;
      price?: number | null;
      format?: string;
    }[]
  >(WATCHMODE + "title/" + id + "/sources/?apiKey=" + encodeURIComponent(key), {
    signal,
    secret: true,
  });
  const seen = new Set<string>();
  return sources
    .filter((s) => s.region === region)
    .flatMap((s) => {
      const key = s.name + "|" + s.type;
      if (seen.has(key)) return [];
      seen.add(key);
      return [
        {
          name: s.name,
          type: SERVICE_TYPE[s.type] ?? s.type,
          url: secure(s.web_url),
          price: s.price ? "$" + s.price.toFixed(2) : undefined,
        },
      ];
    });
}

const SERVICE_TYPE: Record<string, string> = {
  sub: "Subscription",
  flatrate: "Subscription",
  rent: "Rent",
  buy: "Buy",
  free: "Free",
  ads: "Free with ads",
  tve: "TV provider",
};

/** TMDB's JustWatch data, which links to one JustWatch page for all services. */
export function tmdbServices(region: TmdbWatchRegion | undefined): Service[] {
  if (!region) return [];
  const url = secure(region.link);
  return (["flatrate", "free", "ads", "rent", "buy"] as const).flatMap((type) =>
    (region[type] ?? []).map((p) => ({ name: p.provider_name, type: SERVICE_TYPE[type], url })),
  );
}

export interface Subtitle {
  language: string;
  name: string;
  url: string;
  downloads: number;
}

export async function openSubtitles(
  query: { imdbId: string; series: boolean; season?: number; episode?: number },
  key: string,
  signal: AbortSignal,
): Promise<Subtitle[]> {
  const id = String(Number(query.imdbId.slice(2)));
  const params = new URLSearchParams({ order_by: "download_count" });
  if (query.series) {
    params.set("parent_imdb_id", id);
    if (query.season) params.set("season_number", String(query.season));
    if (query.episode) params.set("episode_number", String(query.episode));
  } else params.set("imdb_id", id);
  const { data } = await getJson<{
    data: {
      attributes: {
        language: string;
        release?: string;
        download_count: number;
        url: string;
        files?: { file_name?: string }[];
      };
    }[];
  }>("https://api.opensubtitles.com/api/v1/subtitles?" + params, {
    signal,
    secret: true,
    headers: { "Api-Key": key },
  });
  return data.flatMap(({ attributes: a }) => {
    const url = secure(a.url);
    return url
      ? [
          {
            language: a.language,
            name: a.release || a.files?.[0]?.file_name || "Subtitles",
            url,
            downloads: a.download_count,
          },
        ]
      : [];
  });
}
