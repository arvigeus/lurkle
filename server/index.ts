import { handleGuide } from "./guide";
import { gameDetails } from "./gameDetails";
import { gameMetadata } from "./gameMetadata";
// The Worker runs only for /api; static assets serve everything else.
import { gamePlayer } from "./gamePlayer";
import { handleGutenberg } from "./gutenberg";
import { handleManga } from "./manga";
import { handleMal } from "./mal";
import { handlePodcasts } from "./podcasts";
import { handleMusic } from "./music";
import { handleAudiobooks } from "./audiobooks";
import { privateJson } from "./respond";

export async function route(
  request: Request,
  waitUntil: (work: Promise<unknown>) => void,
  limiter: RateLimit,
): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname === "/api/game-player") return gamePlayer();
  if (
    pathname !== "/api/guide" &&
    pathname !== "/api/game-details" &&
    pathname !== "/api/game-metadata" &&
    pathname !== "/api/gutenberg" &&
    pathname !== "/api/podcasts" &&
    pathname !== "/api/audiobooks" &&
    pathname !== "/api/manga" &&
    pathname !== "/api/music" &&
    pathname !== "/api/mal"
  )
    return privateJson({ error: "Not found." }, 404);

  // No accounts here. Use the edge-supplied address, never a client ID or query.
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const { success } = await limiter.limit({ key: pathname + ":" + ip });
  if (!success) {
    const response = privateJson({ error: "Too many requests. Try again in a minute." }, 429);
    response.headers.set("X-Lurkle-Limit", "minute");
    response.headers.set("Retry-After", "60");
    return response;
  }
  if (pathname === "/api/guide") return handleGuide(request, waitUntil);
  if (pathname === "/api/manga") return handleManga(request);
  if (pathname === "/api/gutenberg") return handleGutenberg(request);
  if (pathname === "/api/podcasts") return handlePodcasts(request);
  if (pathname === "/api/audiobooks") return handleAudiobooks(request);
  if (pathname === "/api/game-details") return gameDetails(request);
  if (pathname === "/api/game-metadata") return gameMetadata(request);
  return pathname === "/api/music" ? handleMusic(request, waitUntil) : handleMal(request);
}

export default {
  fetch: (request, env, context) =>
    route(request, (work) => context.waitUntil(work), env.API_LIMIT),
} satisfies ExportedHandler<Env>;
