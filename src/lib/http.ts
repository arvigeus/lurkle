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
    response = await fetch(url, {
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
    throw new ServiceError("Couldn’t reach " + new URL(url).hostname + ".");
  }
  if (!response.ok)
    throw new ServiceError(
      response.status === 401 || response.status === 403
        ? "The service refused the request. Check your key in Settings."
        : new URL(url).hostname + " returned HTTP " + response.status + ".",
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
    throw new ServiceError(new URL(url).hostname + " sent an unreadable answer.");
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
