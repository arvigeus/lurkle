// AniList: the public anime catalog, and anime details. Titles carry their
// MyAnimeList ID, which is the anime's identity everywhere in Lurkle.
import { postJson, ServiceError } from "../lib/http";
import { joinInfo, plainText } from "../lib/text";
import { youtubeVideo } from "../lib/url";
import type { Title } from "../media";
import type { Filters, Page, TitleDetails } from "./types";

const API = "https://graphql.anilist.co";

async function graphql<T>(query: string, variables: object, signal: AbortSignal): Promise<T> {
  const result = await postJson<{ data?: T; errors?: { message: string }[] }>(
    API,
    { query, variables },
    { signal },
  );
  if (!result.data) throw new ServiceError("AniList couldn’t load this selection.");
  return result.data;
}

interface Media {
  id: number;
  idMal: number | null;
  format?: string;
  isAdult?: boolean;
  title: { english: string | null; romaji: string };
  coverImage?: { large?: string };
  bannerImage?: string | null;
  startDate?: { year: number | null };
  averageScore?: number | null;
  genres?: string[];
  episodes?: number | null;
  description?: string | null;
  siteUrl?: string;
}

const MEDIA_FIELDS =
  "id idMal format isAdult title{english romaji} coverImage{large} bannerImage startDate{year} averageScore genres episodes siteUrl";

/** A title from AniList, or undefined for anime that MyAnimeList doesn't list. */
function title(x: Media, space: "movies" | "series"): Title | undefined {
  if (!x.idMal) return;
  return {
    kind: "title",
    space,
    ref: { source: "anime", id: x.idMal },
    malId: x.idMal,
    anilistId: x.id,
    name: x.title.english || x.title.romaji,
    year: x.startDate?.year ? String(x.startDate.year) : undefined,
    art: x.coverImage?.large,
    backdrop: x.bannerImage ?? undefined,
    overview: plainText(x.description),
    genres: x.genres,
    rating: x.averageScore ? x.averageScore / 10 : undefined,
    episodeCount: x.episodes ?? undefined,
    link: x.siteUrl,
  };
}

const LIST_QUERY = `query($page:Int!,$format:MediaFormat!,$search:String,$genre:String,$season:MediaSeason,
$status:MediaStatus,$after:FuzzyDateInt,$before:FuzzyDateInt,$minScore:Int,$sort:[MediaSort]){
 Page(page:$page,perPage:24){pageInfo{hasNextPage}
  media(type:ANIME,format:$format,season:$season,status:$status,isAdult:false,search:$search,genre:$genre,
   startDate_greater:$after,startDate_lesser:$before,averageScore_greater:$minScore,sort:$sort){
   ${MEDIA_FIELDS} description(asHtml:false)}}}`;

const SORTS: Record<string, string> = {
  popular: "POPULARITY_DESC",
  rating: "SCORE_DESC",
  votes: "POPULARITY_DESC",
  newest: "START_DATE_DESC",
  oldest: "START_DATE",
};

export async function browseAnilist(
  space: "movies" | "series",
  query: string,
  page: number,
  f: Filters,
  signal: AbortSignal,
): Promise<Page<Title>> {
  const minScore = Number(f.rating);
  const data = await graphql<{ Page: { pageInfo: { hasNextPage: boolean }; media: Media[] } }>(
    LIST_QUERY,
    {
      page,
      format: space === "movies" ? "MOVIE" : "TV",
      season: f.season || undefined,
      status: f.status || undefined,
      search: query || undefined,
      genre: f.genre || undefined,
      // FuzzyDateInt is YYYYMMDD; the bounds are exclusive.
      after: f.minYear ? (Number(f.minYear) - 1) * 10000 + 1231 : undefined,
      before: f.maxYear ? (Number(f.maxYear) + 1) * 10000 + 101 : undefined,
      minScore: minScore > 0 ? Math.min(99, Math.ceil(minScore * 10) - 1) : undefined,
      sort: [SORTS[f.sort ?? ""] ?? (query ? "SEARCH_MATCH" : "POPULARITY_DESC")],
    },
    signal,
  );
  return {
    items: data.Page.media.flatMap((x) => title(x, space) ?? []),
    next: data.Page.pageInfo.hasNextPage ? page + 1 : undefined,
  };
}

/** Anime by MyAnimeList ID, with whether it is a film or a series. */
export async function anilistTitle(malId: number, signal: AbortSignal) {
  const data = await graphql<{ Media: Media | null }>(
    `query($id:Int!){Media(idMal:$id,type:ANIME,isAdult:false){${MEDIA_FIELDS} description(asHtml:false)}}`,
    { id: malId },
    signal,
  );
  if (!data.Media) return;
  return title(data.Media, data.Media.format === "MOVIE" ? "movies" : "series");
}

/** Episode count, studio and other facts for a title's line, such as "2009 · Action · 64 episodes". */
export const animeInfo = (x: Title) =>
  joinInfo(x.year, x.genres?.[0], (x.episodeCount ?? 0) > 1 && x.episodeCount + " episodes");

export async function anilistDetails(malId: number, signal: AbortSignal): Promise<TitleDetails> {
  const query = `query($id:Int!){Media(idMal:$id,type:ANIME,isAdult:false){
 ${MEDIA_FIELDS} description(asHtml:false) duration trailer{id site}
 studios(isMain:true){nodes{name}}
 characters(sort:ROLE,perPage:24){edges{node{name{full} image{medium}} voiceActors(language:JAPANESE){name{full} image{medium} siteUrl}}}
 relations{nodes{${MEDIA_FIELDS}}} recommendations(perPage:12){nodes{mediaRecommendation{${MEDIA_FIELDS}}}}}}`;
  const data = await graphql<{
    Media:
      | (Media & {
          duration?: number | null;
          trailer?: { id: string; site: string } | null;
          studios: { nodes: { name: string }[] };
          characters: {
            edges: {
              node: { name: { full: string }; image?: { medium?: string } };
              voiceActors: {
                name: { full: string };
                image?: { medium?: string };
                siteUrl?: string;
              }[];
            }[];
          };
          relations: { nodes: Media[] };
          recommendations: { nodes: { mediaRecommendation: Media | null }[] };
        })
      | null;
  }>(query, { id: malId }, signal);
  const x = data.Media;
  if (!x) throw new ServiceError("AniList doesn’t list this anime.");
  // Only films and series, which Lurkle can open.
  const related = (rows: (Media | null)[]) =>
    rows.flatMap((a) =>
      a && !a.isAdult && (a.format === "MOVIE" || a.format === "TV")
        ? (title(a, a.format === "MOVIE" ? "movies" : "series") ?? [])
        : [],
    );
  const trailer = x.trailer?.site === "youtube" ? youtubeVideo(x.trailer.id) : undefined;
  return {
    anilistId: x.id,
    backdrop: x.bannerImage ?? undefined,
    genres: x.genres,
    rating: x.averageScore ? x.averageScore / 10 : undefined,
    runtime: x.duration ?? undefined,
    overview: plainText(x.description),
    episodeCount: x.episodes ?? undefined,
    studios: x.studios.nodes.map((s) => s.name),
    trailers: trailer ? [{ name: "Trailer", url: trailer }] : [],
    cast: x.characters.edges.map((c) => {
      const actor = c.voiceActors[0];
      return {
        name: actor?.name.full || c.node.name.full,
        role: actor ? c.node.name.full : undefined,
        art: actor?.image?.medium || c.node.image?.medium,
        link: actor?.siteUrl,
      };
    }),
    related: related(x.relations.nodes),
    recommended: related(x.recommendations.nodes.map((r) => r.mediaRecommendation)),
  };
}
