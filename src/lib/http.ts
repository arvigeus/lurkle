import { pauseDailyApi, retrySeconds, serviceFetch } from "./cooldown";
// JSON requests to catalogs and services.

/** A failure whose message is written for the person using the app. */
export class ServiceError extends Error {
  override name = "ServiceError";
  /** The HTTP status of a refused request. */
  readonly status: number | undefined;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

const serviceName = (url: string) => (url.startsWith("/") ? "Lurkle" : new URL(url).hostname);

export class ApiLimitError extends ServiceError {}

// Cloudflare can reject the request before our Worker runs. Only error 1027
// confirms daily exhaustion. Other edge rules can also return a bare 429.
async function checkApiLimit(response: Response, url: string) {
  const { status, headers } = response;
  const limit = headers.get("X-Lurkle-Limit");
  const seconds = retrySeconds(response);
  const wait = seconds
    ? "Try again in " + seconds + (seconds === 1 ? " second." : " seconds.")
    : "Try again later.";
  if (status === 429 && limit === "minute")
    throw new ApiLimitError(
      "Too many requests. " + (seconds === 60 ? "Try again in a minute." : wait),
      status,
    );
  if (limit === "apple" || limit === "upstream") {
    const service =
      limit === "apple"
        ? url.startsWith("/api/podcasts")
          ? "Apple Podcasts"
          : "Apple Books"
        : "The service";
    throw new ApiLimitError(
      service +
        (status === 429 ? " is temporarily limiting requests. " : " is temporarily unavailable. ") +
        wait,
      status,
    );
  }
  const body = await response.text().catch(() => "");
  const text = body.replace(/<[^>]+>/g, " ");
  if (
    limit === "daily" ||
    headers.get("cf-error-code") === "1027" ||
    /(?:error(?:\s+code)?[\s:]*|["'](?:error_)?code["']\s*:\s*["']?)1027\b/i.test(text)
  ) {
    if (limit !== "daily") pauseDailyApi(url);
    throw new ApiLimitError(
      "Lurkle’s daily Cloudflare request limit has been reached. It resets at 00:00 UTC.",
      status,
    );
  }
  if (status === 429)
    throw new ApiLimitError(
      "Requests are temporarily limited. " +
        wait +
        " If the daily limit was reached, it resets at 00:00 UTC.",
      status,
    );
}

export interface RequestOptions {
  signal?: AbortSignal;
  /** Milliseconds before the request gives up. */
  timeout?: number;
  /**
   * The request carries a key. It is never cached and never follows a
   * redirect, so the key stays with the service that issued it.
   */
  secret?: boolean;
  /** Ask the server even when the browser holds a fresh copy. */
  revalidate?: boolean;
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
}

const DEFAULT_TIMEOUT = 20_000;

/** Combine a caller's signal with a timeout. */
export function deadline(signal: AbortSignal | undefined, ms = DEFAULT_TIMEOUT): AbortSignal {
  const timeout = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

export const isAbort = (error: unknown) =>
  error instanceof DOMException && (error.name === "AbortError" || error.name === "TimeoutError");

/** Message for an error from any request, for display. */
export function describeError(error: unknown, fallback = "Something went wrong."): string {
  if (error instanceof ServiceError) return error.message;
  if (error instanceof DOMException && error.name === "TimeoutError")
    return "The service took too long to answer.";
  return fallback;
}

export async function request(url: string, options: RequestOptions = {}): Promise<Response> {
  const { signal, timeout, secret, revalidate, method = "GET", headers, body } = options;
  let response: Response;
  try {
    response = await serviceFetch(url, {
      method,
      headers,
      body,
      signal: deadline(signal, timeout),
      credentials: "omit",
      cache: secret ? "no-store" : revalidate ? "no-cache" : "default",
      redirect: secret ? "error" : "follow",
    });
  } catch (error) {
    if (isAbort(error)) throw error;
    throw new ServiceError("Couldn’t reach " + serviceName(url) + ".");
  }
  if (!response.ok && url.startsWith("/api/")) await checkApiLimit(response, url);
  const seconds = retrySeconds(response);
  if (seconds) {
    throw new ServiceError(
      serviceName(url) + " is temporarily unavailable. Try again in " + seconds + " seconds.",
      response.status,
    );
  }
  if (response.status === 502 && url.startsWith("/api/audiobooks?"))
    throw new ServiceError("Couldn’t load the Apple Books catalog. Try again later.", 502);
  if (!response.ok)
    throw new ServiceError(
      response.status === 401 || response.status === 403
        ? "The service refused the request. Check your key in Settings."
        : serviceName(url) + " returned HTTP " + response.status + ".",
      response.status,
    );
  return response;
}

export async function getJson<T>(url: string, options?: RequestOptions): Promise<T> {
  const response = await request(url, options);
  try {
    return (await response.json()) as T;
  } catch (error) {
    if (isAbort(error)) throw error;
    throw new ServiceError(serviceName(url) + " sent an unreadable answer.");
  }
}

export function postJson<T>(url: string, body: unknown, options?: RequestOptions): Promise<T> {
  return getJson<T>(url, {
    ...options,
    method: "POST",
    headers: { "Content-Type": "application/json", ...options?.headers },
    body: JSON.stringify(body),
  });
}
