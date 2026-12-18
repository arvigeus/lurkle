// A provider list kept elsewhere, such as a file on GitHub, loaded from its
// address. Lurkle reloads it, so the list's author can change it for everyone.
import { describeError, request, ServiceError } from "../lib/http";
import { secure } from "../lib/url";
import { readProviders } from "./file";
import type { Provider } from "./provider";

/** Reload a list once its last check is this old. */
export const REFRESH_INTERVAL = 60 * 60 * 1000;

export interface ProviderList {
  url: string;
  /** From the last successful load. */
  providers: Provider[];
  /** Time of the last successful load. */
  updated: number;
  /** Time of the last attempt. */
  checked: number;
  /** Why the last attempt failed. */
  error?: string;
}

/** Download and check a list. Throws an error to show. */
export async function loadProviderList(
  address: string,
  signal?: AbortSignal,
): Promise<ProviderList> {
  const url = secure(address.trim());
  if (!url) throw new ServiceError("Use an HTTPS address for the provider list.");
  let text: string;
  try {
    // Revalidated, so edits show up without downloading an unchanged file again.
    const response = await request(url, { signal, timeout: 15_000, revalidate: true });
    text = await response.text();
  } catch (error) {
    throw new ServiceError(
      describeError(error) + " The list’s server must also let other sites read it (CORS).",
    );
  }
  const now = Date.now();
  return { url, providers: readProviders(text), updated: now, checked: now };
}

export const isStale = (list: ProviderList, now = Date.now()) =>
  now - list.checked >= REFRESH_INTERVAL;

/** Load a list again. On failure it keeps its providers and records why. */
export async function refreshProviderList(list: ProviderList): Promise<ProviderList> {
  try {
    return await loadProviderList(list.url);
  } catch (error) {
    return { ...list, checked: Date.now(), error: describeError(error) };
  }
}
