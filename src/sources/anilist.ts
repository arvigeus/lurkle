import type { StaffProfile } from "./staffProfile";
// AniList: the public anime catalog, and anime details. Titles carry their
// MyAnimeList ID, which is the anime's identity everywhere in Lurkle.
import { postJson, ServiceError } from "../lib/http";
import { joinInfo, plainText } from "../lib/text";
import { youtubeVideo } from "../lib/url";
import type { Book, Title } from "../media";
import type { Filters, Page, Person, TitleDetails } from "./types";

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
  startDate?: { year: number | null; month?: number | null; day?: number | null };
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

function listVariables(query: string, f: Filters) {
  const minScore = Number(f.rating);
  return {
    status: f.status || undefined,
    search: query || undefined,
    genre: f.genre || undefined,
    // FuzzyDateInt is YYYYMMDD; the bounds are exclusive.
    after: f.minYear ? (Number(f.minYear) - 1) * 10000 + 1231 : undefined,
    before: f.maxYear ? (Number(f.maxYear) + 1) * 10000 + 101 : undefined,
    minScore: minScore > 0 ? Math.min(99, Math.ceil(minScore * 10) - 1) : undefined,
    sort: [SORTS[f.sort ?? ""] ?? (query ? "SEARCH_MATCH" : "POPULARITY_DESC")],
  };
}

interface Manga extends Media {
  staff: { edges: { role: string; node: { name: { full: string } } }[] };
  chapters?: number | null;
  volumes?: number | null;
  status?: string;
}
const MANGA_FIELDS = `id title{english romaji} coverImage{large} startDate{year} siteUrl
 staff(perPage:5,sort:RELEVANCE){edges{role node{name{full}}}}`;
function mangaBook(x: Manga): Book {
  const creators = x.staff.edges.filter((e) => /story|art|author|illustrat/i.test(e.role));
  return {
    kind: "book",
    space: "books",
    id: "manga-" + x.id,
    romaji: x.title.romaji,
    name: x.title.english || x.title.romaji,
    art: x.coverImage?.large,
    year: x.startDate?.year?.toString(),
    link: x.siteUrl,
    author: [...new Set(creators.map((e) => e.node.name.full))].join(", ") || undefined,
  };
}

export async function browseManga(
  query: string,
  page: number,
  f: Filters,
  signal: AbortSignal,
): Promise<Page<Book>> {
  const { Page } = await graphql<{ Page: { pageInfo: { hasNextPage: boolean }; media: Manga[] } }>(
    `query($page:Int!,$search:String,$genre:String,$status:MediaStatus,$after:FuzzyDateInt,$before:FuzzyDateInt,$minScore:Int,$sort:[MediaSort]){
 Page(page:$page,perPage:24){pageInfo{hasNextPage}
 media(type:MANGA,format:MANGA,isAdult:false,search:$search,genre:$genre,status:$status,
 startDate_greater:$after,startDate_lesser:$before,averageScore_greater:$minScore,sort:$sort){${MANGA_FIELDS}}}}`,
    { page, ...listVariables(query, f) },
    signal,
  );
  return {
    items: Page.media.map(mangaBook),
    next: Page.pageInfo.hasNextPage ? page + 1 : undefined,
  };
}

export async function mangaDetails(id: string, signal: AbortSignal) {
  const { Media: x } = await graphql<{ Media: Manga | null }>(
    `query($id:Int!){
 Media(id:$id,type:MANGA,format:MANGA,isAdult:false){${MANGA_FIELDS} description(asHtml:false) genres averageScore status chapters volumes}}`,
    { id: Number(id.slice(6)) },
    signal,
  );
  if (!x) throw new ServiceError("AniList doesn’t list this manga.");
  return {
    book: mangaBook(x),
    overview: plainText(x.description),
    genres: x.genres,
    gallery: [],
    chapters: x.chapters ?? undefined,
    volumes: x.volumes ?? undefined,
    score: x.averageScore ? x.averageScore / 10 : undefined,
    status: x.status === "RELEASING" ? "Publishing" : x.status?.toLowerCase().replaceAll("_", " "),
  };
}

export async function browseAnilist(
  space: "movies" | "series",
  query: string,
  page: number,
  f: Filters,
  signal: AbortSignal,
): Promise<Page<Title>> {
  const data = await graphql<{ Page: { pageInfo: { hasNextPage: boolean }; media: Media[] } }>(
    LIST_QUERY,
    {
      page,
      format: space === "movies" ? "MOVIE" : "TV",
      season: f.season || undefined,
      ...listVariables(query, f),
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

interface AnimeCredits {
  staff?: {
    pageInfo?: { hasNextPage: boolean };
    edges: {
      role: string;
      node: { id: number; name: { full: string }; image?: { medium?: string }; siteUrl?: string };
    }[];
  };
  characters: {
    pageInfo?: { hasNextPage: boolean };
    edges: {
      node: { name: { full: string }; image?: { medium?: string } };
      voiceActors: {
        id: number;
        name: { full: string };
        image?: { medium?: string };
        siteUrl?: string;
      }[];
    }[];
  };
}
const CREDIT_FIELDS = ` staff(perPage:50,page:$page){pageInfo{hasNextPage} edges{role node{id name{full} image{medium} siteUrl}}}
 characters(sort:ROLE,perPage:50,page:$page){pageInfo{hasNextPage} edges{node{name{full} image{medium}} voiceActors(language:JAPANESE){id name{full} image{medium} siteUrl}}}
`;
function credits(x: AnimeCredits) {
  return {
    crew: x.staff?.edges.map(({ role, node }) => ({
      role,
      name: node.name.full,
      art: node.image?.medium,
      link: node.siteUrl,
      anilistStaff: node.id,
    })),
    cast: x.characters.edges.flatMap((c) => {
      return (c.voiceActors.length ? c.voiceActors : [undefined]).map((actor) => ({
        name: actor?.name.full || c.node.name.full,
        role: actor && c.node.name.full ? "Voice of " + c.node.name.full : undefined,
        art: actor?.image?.medium || c.node.image?.medium,
        link: actor?.siteUrl,
        anilistStaff: actor?.id,
      }));
    }),

    moreCredits: !!(x.staff?.pageInfo?.hasNextPage || x.characters.pageInfo?.hasNextPage),
  };
}
export async function moreAnimeCredits(id: number, page: number, signal: AbortSignal) {
  const data = await graphql<{ Media: AnimeCredits }>(
    `query($id:Int!,$page:Int!){Media(id:$id,type:ANIME,isAdult:false){${CREDIT_FIELDS}}}`,
    { id, page },
    signal,
  );
  const result = credits(data.Media);
  return {
    items: [...result.cast, ...(result.crew ?? [])],
    next: result.moreCredits ? page + 1 : undefined,
  };
}

export async function anilistDetails(malId: number, signal: AbortSignal): Promise<TitleDetails> {
  const query = `query($id:Int!,$page:Int=1){Media(idMal:$id,type:ANIME,isAdult:false){
 ${MEDIA_FIELDS} description(asHtml:false) duration trailer{id site}
 studios(isMain:true){nodes{name}}
 ${CREDIT_FIELDS}
 relations{nodes{${MEDIA_FIELDS}}} recommendations(perPage:12){nodes{mediaRecommendation{${MEDIA_FIELDS}}}}}}`;
  const data = await graphql<{
    Media:
      | (Media &
          AnimeCredits & {
            duration?: number | null;
            trailer?: { id: string; site: string } | null;
            studios: { nodes: { name: string }[] };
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
    ...credits(x),
    related: related(x.relations.nodes),
    recommended: related(x.recommendations.nodes.map((r) => r.mediaRecommendation)),
  };
}

interface StaffWork {
  node: Media | null;
  staffRole?: string | null;
  characters?: { name: { full: string } }[] | null;
}
type WorkList = { edges: StaffWork[]; pageInfo: { hasNextPage: boolean } };

export function staffCredits(voices: StaffWork[], production: StaffWork[]) {
  const map = (rows: StaffWork[], voice: boolean) =>
    rows.flatMap(({ node, characters, staffRole }) => {
      if (!node || node.isAdult || node.format === "MUSIC") return [];
      const item = title(node, node.format === "MOVIE" ? "movies" : "series");
      if (!item) return [];
      const date = node.startDate;
      return [
        {
          title: item,
          job: voice ? "Voice actor" : staffRole || "Crew",
          character:
            characters
              ?.map((c) => c.name.full)
              .filter(Boolean)
              .join(" / ") || undefined,
          date: (date?.year ?? 0) * 10000 + (date?.month ?? 0) * 100 + (date?.day ?? 0),
        },
      ];
    });
  return [...map(voices, true), ...map(production, false)];
}

const WORK_FIELDS =
  "id idMal format isAdult title{english romaji} coverImage{large} startDate{year month day} siteUrl";
const PROFILE_FIELDS =
  "name{native alternative} languageV2 primaryOccupations gender dateOfBirth{year month day} dateOfDeath{year month day} age yearsActive homeTown bloodType description(asHtml:true)";
export async function anilistStaff(id: number, page: number, signal: AbortSignal) {
  const data = await graphql<{
    Staff: (Partial<StaffProfile> & { characterMedia: WorkList; staffMedia: WorkList }) | null;
  }>(
    `query($id:Int!,$page:Int!){Staff(id:$id){
 ${page === 1 ? PROFILE_FIELDS : ""}
 characterMedia(page:$page,perPage:25,sort:[START_DATE_DESC]){
 pageInfo{hasNextPage} edges{characters{name{full}} node{${WORK_FIELDS}}}}
 staffMedia(type:ANIME,page:$page,perPage:25,sort:[START_DATE_DESC]){
 pageInfo{hasNextPage} edges{staffRole node{${WORK_FIELDS}}}}
 }}`,
    { id, page },
    signal,
  );
  if (!data.Staff) throw new ServiceError("AniList couldn’t load this profile.");
  const { characterMedia, staffMedia, ...profile } = data.Staff;
  return {
    profile: profile.name ? { ...profile, name: profile.name } : undefined,
    items: staffCredits(characterMedia.edges, staffMedia.edges),
    next:
      characterMedia.pageInfo.hasNextPage || staffMedia.pageInfo.hasNextPage ? page + 1 : undefined,
  };
}

export async function searchAnilistPeople(
  kind: "characters" | "staff",
  search: string,
  manga: boolean,
  page: number,
  signal: AbortSignal,
): Promise<Page<Person>> {
  type Entry = {
    id: number;
    name: { full: string; native?: string };
    image?: { medium?: string };
    primaryOccupations?: string[];
  };
  const staff = kind === "staff";
  const { Page } = await graphql<{
    Page: { pageInfo: { hasNextPage: boolean }; results: Entry[] };
  }>(
    `query($page:Int!,$search:String!){
 Page(page:$page,perPage:24){pageInfo{hasNextPage}
 results:${kind}(search:$search){id name{full native} image{medium} ${staff ? "primaryOccupations" : ""}}}}`,
    { page, search },
    signal,
  );
  return {
    items: Page.results.map((p) => ({
      name: p.name.full || p.name.native || "Unknown",
      role: p.primaryOccupations?.join(", ") || p.name.native,
      art: p.image?.medium,
      manga,
      ...(staff ? { anilistStaff: p.id } : { anilistCharacter: p.id }),
    })),
    next: Page.pageInfo.hasNextPage ? page + 1 : undefined,
  };
}

// Anime staff have separate voice and production credits in anilistStaff.
// Characters and manga staff each have one media connection.
export async function anilistAppearances(
  id: number,
  character: boolean,
  manga: boolean,
  page: number,
  signal: AbortSignal,
) {
  type Edge = { node: Media | Manga | null; staffRole?: string; characterRole?: string };
  const fields = character ? "name{native alternative} description(asHtml:true)" : PROFILE_FIELDS;
  const data = await graphql<{
    person:
      | (Partial<StaffProfile> & { works: { pageInfo: { hasNextPage: boolean }; edges: Edge[] } })
      | null;
  }>(
    `query($id:Int!,$page:Int!){person:${character ? "Character" : "Staff"}(id:$id){
 ${page === 1 ? fields : ""}
 works:${character ? "media" : "staffMedia"}(type:${manga ? "MANGA" : "ANIME"},page:$page,perPage:25,sort:[START_DATE_DESC]){
 pageInfo{hasNextPage} edges{${character ? "characterRole" : "staffRole"} node{${manga ? MANGA_FIELDS + " isAdult format" : WORK_FIELDS}}}}
 }}`,
    { id, page },
    signal,
  );
  if (!data.person) throw new ServiceError("AniList couldn’t load this profile.");
  const { works, ...profile } = data.person;
  const items = works.edges.flatMap(({ node, characterRole, staffRole }) => {
    if (!node || node.isAdult || node.format === "MUSIC") return [];
    const item =
      "staff" in node
        ? mangaBook(node)
        : title(node, node.format === "MOVIE" ? "movies" : "series");
    if (!item) return [];
    const job = characterRole
      ? characterRole[0] + characterRole.slice(1).toLowerCase()
      : staffRole || "Staff";
    return [{ title: item, job, date: node.startDate?.year ?? 0 }];
  });
  return {
    profile: profile.name ? { ...profile, name: profile.name } : undefined,
    items,
    next: works.pageInfo.hasNextPage ? page + 1 : undefined,
  };
}
