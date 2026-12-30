import { UpstreamLimit } from "./upstream";
// Responses shared by the handlers in this folder.

/** An error whose message is written for the person using the app. */
export class PublicError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** JSON that no browser or cache may keep. Errors and anything per-person use this. */
export function privateJson(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

/** JSON that is the same for every visitor: browsers keep it five minutes, the edge for `seconds`. */
export function sharedJson(body: unknown, seconds: number): Response {
  return Response.json(body, {
    headers: { "Cache-Control": `public, max-age=300, s-maxage=${seconds}` },
  });
}

export function errorResponse(error: unknown, service: string): Response {
  if (error instanceof UpstreamLimit) {
    const response = privateJson({ error: service + " is temporarily unavailable." }, error.status);
    response.headers.set("Retry-After", String(error.seconds));
    response.headers.set("X-Lurkle-Limit", error.source);
    return response;
  }
  if (error instanceof PublicError) return privateJson({ error: error.message }, error.status);
  // The message stays out of the reply: it may carry details of the upstream request.
  console.error(service + " lookup failed:", error instanceof Error ? error.name : typeof error);
  return privateJson({ error: service + " is unavailable." }, 502);
}
