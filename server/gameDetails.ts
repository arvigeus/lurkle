import { upstreamFetch } from "./upstream";
import type { Enrichment } from "../src/games/enrichmentTypes";
import { errorResponse, privateJson } from "./respond";

// Workers reject redirect "error" without a compatibility flag. Manual mode
// exposes 3xx as non-OK, so we never forward credentials to a redirect.
class CredentialsRejected extends Error {}

function credentials(request: Request) {
  const auth = request.headers.get("Authorization");
  if (!auth?.startsWith("Basic ") || auth.length > 512) return;
  try {
    const pair = /^([a-zA-Z0-9_-]+):([a-zA-Z0-9_-]+)$/.exec(atob(auth.slice(6)));
    if (pair) return { client: pair[1], secret: pair[2] };
  } catch {
    // Malformed credentials still allow public hash lookups.
  }
}
type Row = Record<string, unknown>;
const row = (v: unknown): Row => (v && typeof v === "object" ? (v as Row) : {});
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.map(row) : []);
const text = (v: unknown) => (typeof v === "string" ? v.trim() || undefined : undefined);
const names = (v: unknown) =>
  [
    ...new Set(
      rows(v)
        .map((x) => text(x.name))
        .filter(Boolean),
    ),
  ].join(", ") || undefined;

let token: { fingerprint: string; value: string; expires: number } | undefined;
async function access(client: string, secret: string, signal: AbortSignal) {
  // A public client ID alone must never unlock a cached app token.
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(client + ":" + secret),
  );
  const fingerprint = Array.from(new Uint8Array(digest)).join(",");
  if (token?.fingerprint === fingerprint && token.expires > Date.now()) return token.value;
  const response = await upstreamFetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    signal,
    redirect: "manual",
    body: new URLSearchParams({
      client_id: client,
      client_secret: secret,
      grant_type: "client_credentials",
    }),
  });
  if (response.status === 400 || response.status === 401) throw new CredentialsRejected();
  if (!response.ok) throw new Error("Twitch authentication failed");
  const data = row(await response.json());
  const value = text(data.access_token);
  if (!value) throw new Error("Missing Twitch access token");
  token = { fingerprint, value, expires: Date.now() + (Number(data.expires_in) - 60) * 1000 };
  return value;
}

async function igdb(
  id: number,
  client: string,
  secret: string,
  signal: AbortSignal,
): Promise<Enrichment> {
  const bearer = await access(client, secret, signal);
  const response = await upstreamFetch("https://api.igdb.com/v4/games", {
    method: "POST",
    signal,
    redirect: "manual",
    headers: {
      "Client-ID": client,
      Authorization: "Bearer " + bearer,
      "Content-Type": "text/plain",
    },
    body:
      "fields summary,genres.name,game_modes.name,franchises.name,involved_companies.company.name,involved_companies.developer,involved_companies.publisher,first_release_date,total_rating,total_rating_count,screenshots.image_id,videos.name,videos.video_id; where id = " +
      id +
      "; limit 1;",
  });
  if (response.status === 401 && token?.value === bearer) token = undefined;
  if (response.status === 401 || response.status === 403) throw new CredentialsRejected();
  if (!response.ok) throw new Error("IGDB unavailable");
  const [game] = rows(await response.json());
  if (game?.id !== id) return {};
  const companies = (role: string) =>
    names(
      rows(game.involved_companies)
        .filter((c) => c[role] === true)
        .map((c) => c.company),
    );
  const rating = game.total_rating;
  return {
    summary: text(game.summary),
    genres: names(game.genres),
    modes: names(game.game_modes),
    franchises: names(game.franchises),
    developer: companies("developer"),
    publisher: companies("publisher"),
    year:
      typeof game.first_release_date === "number"
        ? String(new Date(game.first_release_date * 1000).getUTCFullYear())
        : undefined,
    rating:
      typeof rating === "number" &&
      rating >= 0 &&
      rating <= 100 &&
      Number(game.total_rating_count) > 0
        ? Math.round(rating) + "/100"
        : undefined,
    videos: rows(game.videos).flatMap((video) => {
      const id = text(video.video_id);
      if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) return [];
      return [{ name: text(video.name) ?? "Video", url: "https://www.youtube.com/watch?v=" + id }];
    }),
    screenshots: rows(game.screenshots)
      .flatMap((s) =>
        typeof s.image_id === "string" && /^[a-zA-Z0-9_-]+$/.test(s.image_id)
          ? ["https://images.igdb.com/igdb/image/upload/t_720p/" + s.image_id + ".jpg"]
          : [],
      )
      .slice(0, 4),
  };
}

async function lookup(path: string, signal: AbortSignal) {
  const response = await upstreamFetch("https://hasheous.org/api/v1/Lookup/ByHash/" + path, {
    signal,
    redirect: "manual",
  });
  if (response.status === 404) return;
  if (!response.ok) throw new Error("Hasheous unavailable");
  return row(await response.json());
}

export async function gameDetails(request: Request) {
  if (request.method !== "POST") return privateJson({}, 405);
  const sha = request.headers.get("X-Game-SHA1");
  const crc = request.headers.get("X-Game-CRC32");
  if (!sha || !/^[a-f0-9]{40}$/i.test(sha) || (crc !== null && !/^[a-f0-9]{8}$/i.test(crc)))
    return privateJson({}, 400);
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(12000)]);
  try {
    const match =
      (await lookup("sha1/" + sha, signal)) ??
      (crc ? await lookup("crc/" + crc, signal) : undefined);
    if (!match) return privateJson({});
    const mapping = rows(match.metadata).find(
      (m) => m.source === "IGDB" && m.objectType === "Game" && m.status === "Mapped",
    );
    const id = Number(mapping?.immutableId);
    const link = text(mapping?.link);
    const year = String(row(row(match.signature).game).year);
    const result: Enrichment = {
      igdb: link && /^https:\/\/www\.igdb\.com\/games\/[a-z0-9_-]+$/i.test(link) ? link : undefined,
      publisher: text(row(match.publisher).name),
      year: /^\d{4}$/.test(year) ? year : undefined,
      aiDescription: text(
        rows(match.attributes).find((a) => a.attributeName === "AIDescription")?.value,
      ),
    };
    const auth = credentials(request);
    if (Number.isSafeInteger(id) && id > 0 && auth) {
      const extra = await igdb(id, auth.client, auth.secret, signal).catch((error): Enrichment => ({
        problem:
          error instanceof CredentialsRejected
            ? "Check your IGDB client ID and secret in Settings."
            : "IGDB details are temporarily unavailable.",
      }));
      return privateJson({
        ...result,
        ...extra,
        publisher: result.publisher ?? extra.publisher,
        year: result.year ?? extra.year,
        aiDescription: extra.summary ? undefined : result.aiDescription,
      });
    }
    return privateJson(result);
  } catch (error) {
    return errorResponse(error, "Game details");
  }
}
