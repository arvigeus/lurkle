import { upstreamFetch } from "./upstream";
import { errorResponse, privateJson } from "./respond";

// XMLTV publishers don't send CORS headers. Relay only these public archives,
// still compressed, so the Worker never has to buffer the expanded XML.
const guides = {
  atlas: "https://broadcastatlas.com/guide.xml.gz",
  kanya: "https://epg.kanya.io/us/guide.xml.gz",
};
export async function handleGuide(request: Request, waitUntil: (work: Promise<unknown>) => void) {
  if (request.method !== "GET") return privateJson({ error: "Use GET." }, 405);
  const source = new URL(request.url).searchParams.get("source");
  if (source !== "atlas" && source !== "kanya")
    return privateJson({ error: "Unknown guide." }, 400);
  try {
    const key = new Request(new URL("/api/guide?source=" + source, request.url));
    const cache = caches.default;
    const cached = await cache.match(key);
    if (cached) return cached;
    const upstream = await upstreamFetch(guides[source], {
      redirect: "manual",
      signal: AbortSignal.timeout(30000),
    });
    if (
      !upstream.ok ||
      !upstream.body ||
      !/^application\/(?:x-)?gzip\b/i.test(upstream.headers.get("content-type") ?? "")
    )
      return privateJson({ error: "Guide unavailable." }, 502);
    const response = new Response(upstream.body, {
      headers: {
        "Content-Type": "application/gzip",
        "Cache-Control": source === "atlas" ? "public, max-age=1800" : "public, max-age=14400",
        "X-Content-Type-Options": "nosniff",
      },
    });
    waitUntil(cache.put(key, response.clone()));
    return response;
  } catch (error) {
    return errorResponse(error, "TV guide");
  }
}
