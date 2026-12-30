// Shared by browser and Worker fetches. Store deadlines, never request URLs,
// credentials, response bodies or promises belonging to another Worker request.
interface Pause {
  until: number;
  status: number;
  limit?: string;
  fallback?: boolean;
}
const pauses = new Map<string, Pause>();
export function clearCooldowns() {
  pauses.clear();
}
const apple = "https://itunes.apple.com";
const daily = "lurkle:daily";

export function retrySeconds(response: Response) {
  if (response.ok) return;
  const value = response.headers.get("Retry-After")?.trim();
  if (value) {
    if (/^\d+$/.test(value)) {
      const seconds = Number(value);
      if (Number.isSafeInteger(seconds * 1000)) return seconds;
    } else if (/[a-z]/i.test(value)) {
      const date = Date.parse(value);
      if (Number.isFinite(date)) return Math.max(0, Math.ceil((date - Date.now()) / 1000));
    }
  }
  if (response.status === 429) return 60;
}

function remember(key: string, pause: Pause) {
  if (pause.until <= Date.now() || (pauses.get(key)?.until ?? 0) >= pause.until) return;
  for (const [service, entry] of pauses) if (entry.until <= Date.now()) pauses.delete(service);
  if (pauses.size >= 256) pauses.delete(pauses.keys().next().value!);
  pauses.set(key, pause);
}

export function pauseDailyApi(url: string) {
  const route = new URL(url, "https://local.invalid").pathname;
  // A confirmed daily reset supersedes the provisional bare 429 wait.
  if (pauses.get(route)?.fallback) pauses.delete(route);
  const now = new Date();
  remember(daily, { until: now.setUTCHours(24, 0, 0, 0), status: 429, limit: "daily" });
}

function paused(key: string) {
  const pause = pauses.get(key);
  if (!pause) return;
  const seconds = Math.ceil((pause.until - Date.now()) / 1000);
  if (seconds <= 0) {
    pauses.delete(key);
    return;
  }
  const headers = new Headers({ "Retry-After": String(seconds), "Cache-Control": "no-store" });
  if (pause.limit) headers.set("X-Lurkle-Limit", pause.limit);
  return new Response(null, { status: pause.status, headers });
}

export async function serviceFetch(input: string | URL, init?: RequestInit, scope = "") {
  init?.signal?.throwIfAborted();
  const local = typeof input === "string" && input.startsWith("/api/");
  const url = new URL(input, "https://local.invalid");
  const route = url.pathname;
  const service = local
    ? route === "/api/audiobooks" || route === "/api/podcasts"
      ? apple
      : route === "/api/guide"
        ? route + ":" + url.searchParams.get("source")
        : route
    : scope + url.origin;
  const blocked = (local && (paused(daily) || paused(route))) || paused(service);
  if (blocked) return blocked;
  const response = await fetch(input, init);
  const seconds = retrySeconds(response);
  if (seconds) {
    const limit = local ? (response.headers.get("X-Lurkle-Limit") ?? undefined) : undefined;
    const key = local && limit !== "apple" && limit !== "upstream" ? route : service;
    remember(key, {
      fallback: !response.headers.has("Retry-After") && !limit,
      status: response.status,
      until: Date.now() + seconds * 1000,
      limit,
    });
  }
  return response;
}
