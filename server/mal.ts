import { upstreamFetch } from "./upstream";
// POST /api/mal: MyAnimeList rejects the browser preflight for X-MAL-CLIENT-ID,
// so this forwards a fixed set of public anime lookups. It never takes a URL from
// the caller, and it neither logs, caches nor stores the client ID.
import { errorResponse, PublicError, privateJson } from "./respond";

const FIELDS =
  "id,title,main_picture,alternative_titles,start_date,synopsis,mean,num_scoring_users,nsfw,media_type,status,genres,num_episodes,average_episode_duration,studios,start_season,source,rating,background";
const RANKINGS = ["movie", "tv", "bypopularity"];
const MAX_OFFSET = 100000;
/** Larger bodies are refused before parsing. */
const MAX_BODY = 1024;

/** The MyAnimeList API path of a validated lookup. */
export function malPath(input: unknown): string {
  if (typeof input !== "object" || input === null)
    throw new PublicError(400, "Send a JSON object.");
  const get = (key: string): unknown => Reflect.get(input, key);
  const [id, search, ranking, offset = 0] = [
    get("id"),
    get("search"),
    get("ranking"),
    get("offset"),
  ];
  const params = new URLSearchParams({ fields: FIELDS });
  if (typeof id === "number" && Number.isSafeInteger(id) && id > 0)
    return `anime/${id}?${params.toString()}`;
  if (
    typeof offset !== "number" ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset > MAX_OFFSET
  )
    throw new PublicError(400, "Invalid offset.");
  params.set("limit", "100");
  params.set("offset", String(offset));
  if (typeof search === "string" && search.trim().length >= 2 && search.length <= 180) {
    params.set("q", search.trim());
    return `anime?${params.toString()}`;
  }
  if (typeof ranking === "string" && RANKINGS.includes(ranking)) {
    params.set("ranking_type", ranking);
    return `anime/ranking?${params.toString()}`;
  }
  throw new PublicError(400, "Give an anime ID, a search or a ranking.");
}

export function readClient(input: unknown): string {
  const client =
    typeof input === "object" && input !== null && "client" in input ? input.client : undefined;
  if (typeof client !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(client))
    throw new PublicError(400, "Invalid client ID.");
  return client;
}

export async function handleMal(request: Request): Promise<Response> {
  if (request.method !== "POST") return privateJson({ error: "Use POST." }, 405);
  try {
    const body = await request.text();
    if (body.length > MAX_BODY) throw new PublicError(413, "Request too large.");
    let input: unknown;
    try {
      input = JSON.parse(body);
    } catch {
      throw new PublicError(400, "Send a JSON object.");
    }
    const client = readClient(input);
    const response = await upstreamFetch("https://api.myanimelist.net/v2/" + malPath(input), {
      headers: { "X-MAL-CLIENT-ID": client },
      // Never followed, so the client ID can't travel to another host.
      redirect: "manual",
      signal: AbortSignal.timeout(7500),
    });
    if (!response.ok)
      throw new PublicError(response.status === 404 ? 404 : 502, "MyAnimeList refused the lookup.");
    return privateJson(await response.json());
  } catch (error) {
    return errorResponse(error, "MyAnimeList");
  }
}
