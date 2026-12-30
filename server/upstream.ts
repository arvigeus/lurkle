import { serviceFetch, retrySeconds } from "../src/lib/cooldown";

export class UpstreamLimit extends Error {
  readonly seconds: number;
  readonly status: number;
  readonly source: string;
  constructor(status: number, seconds: number, source: string) {
    super("The upstream service requested a cooldown.");
    this.status = status;
    this.seconds = seconds;
    this.source = source;
  }
}

// Check before handlers translate upstream failures to a generic 502.
export async function upstreamFetch(url: string | URL, init?: RequestInit, scope = "") {
  const response = await serviceFetch(url, init, scope);
  const seconds = retrySeconds(response);
  if (seconds !== undefined) {
    void response.body?.cancel();
    throw new UpstreamLimit(
      response.status === 429 ? 429 : 503,
      seconds,
      new URL(url).hostname === "itunes.apple.com" ? "apple" : "upstream",
    );
  }
  return response;
}
