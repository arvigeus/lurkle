import { secure } from "./secure";
export { secure };

/**
 * Like `secure`, but also accepts HTTP. Only for links a person opens in a new
 * tab and for broadcast streams, never for embeds.
 */
export function webLink(value: unknown): string | undefined {
  if (typeof value !== "string" || !value) return;
  try {
    const url = new URL(value);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password)
      return url.href;
  } catch {
    // Not an address.
  }
}

/** Short name of a site, such as youtube.com. */
export const siteName = (url: string) => new URL(url).hostname.replace(/^(?:www|m)\./, "");

/** Open an address in a new tab, without giving it access to this page. */
export function openExternal(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}

/** YouTube page of a video ID, or undefined for anything that isn't one. */
export const youtubeVideo = (id: string | undefined) =>
  id && /^[\w-]{11}$/.test(id) ? "https://www.youtube.com/watch?v=" + id : undefined;
