// A provider list kept elsewhere, such as a file on GitHub, loaded from its
// address. Lurkle reloads it, so the list's author can change it for everyone.
import { describeError, request, ServiceError } from "../lib/http";
import { secure } from "../lib/url";
import { MAX_FILE_SIZE, readList } from "./file";
import * as v from "valibot";
import * as schema from "../schemas";

/** Reload a list once its last check is this old. */
export const REFRESH_INTERVAL = 60 * 60 * 1000;

export type ProviderList = v.InferOutput<typeof schema.ProviderList>;

/** Download and check a list. Throws an error to show. */
export async function loadProviderList(
  address: string,
  signal?: AbortSignal,
): Promise<ProviderList> {
  const url = secure(address.trim());
  if (!url) throw new ServiceError("Use an HTTPS address for the provider list.");
  const { catalogs, ...list } = readList(await download(url, signal));
  if (catalogs.length) {
    const urls = new Set<string>();
    const ids = new Set(list.periodicals?.map((row) => row.id));
    list.periodicals ??= [];
    for (const catalog of catalogs) {
      const indexUrl = new URL(catalog.url, url).href;
      if (urls.has(indexUrl)) continue;
      urls.add(indexUrl);
      for (const row of await loadIndex(indexUrl, signal)) {
        if (ids.has(row.id))
          throw new ServiceError("Duplicate periodical ID across catalogs: " + row.id);
        ids.add(row.id);
        list.periodicals.push(catalog.name ? { ...row, source: catalog.name } : row);
      }
    }
  }
  const now = Date.now();
  return { url, ...list, updated: now, checked: now };
}

async function loadIndex(indexUrl: string, signal?: AbortSignal) {
  const text = await download(indexUrl, signal);
  if (text.length > MAX_FILE_SIZE)
    throw new ServiceError("The periodical index is larger than 1 MB.");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ServiceError("The periodical index isn’t JSON.");
  }
  const parsed = v.safeParse(schema.PeriodicalIndex, data);
  if (!parsed.success) throw new ServiceError("The periodical index is invalid.");
  // Cached lists resolve issue URLs against the feed, so preserve the index's base here.
  return parsed.output.map((row) => ({
    ...row,
    issues: typeof row.issues === "string" ? new URL(row.issues, indexUrl).href : row.issues,
  }));
}

async function download(url: string, signal?: AbortSignal) {
  try {
    // Revalidated, so edits show up without downloading an unchanged file again.
    const response = await request(url, { signal, timeout: 15_000, revalidate: true });
    return await response.text();
  } catch (error) {
    throw new ServiceError(
      describeError(error) + " The list’s server must also let other sites read it (CORS).",
    );
  }
}

export const isStale = (list: ProviderList, now = Date.now()) =>
  now - list.checked >= REFRESH_INTERVAL;

/** Load a list again. On failure it keeps the cached list and records why. */
export async function refreshProviderList(list: ProviderList): Promise<ProviderList> {
  try {
    return await loadProviderList(list.url);
  } catch (error) {
    return { ...list, checked: Date.now(), error: describeError(error) };
  }
}
