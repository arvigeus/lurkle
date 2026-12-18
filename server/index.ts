// The Worker runs only for /api; static assets serve everything else.
import { handleMal } from "./mal";
import { handleMusic } from "./music";
import { privateJson } from "./respond";

export function route(
  request: Request,
  waitUntil: (work: Promise<unknown>) => void,
): Promise<Response> | Response {
  const { pathname } = new URL(request.url);
  if (pathname === "/api/music") return handleMusic(request, waitUntil);
  if (pathname === "/api/mal") return handleMal(request);
  return privateJson({ error: "Not found." }, 404);
}

export default {
  fetch: (request, _env, context) => route(request, (work) => context.waitUntil(work)),
} satisfies ExportedHandler<Env>;
