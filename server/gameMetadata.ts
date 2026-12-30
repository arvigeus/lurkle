import { upstreamFetch } from "./upstream";
import { privateJson } from "./respond";

// Only public HTTPS names on the default port, including after redirects.
export function publicAddress(value: string | null, base?: URL) {
  if (!value || value.length > 4096) return;
  const url = URL.parse(value, base);
  if (
    !url ||
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(url.hostname) ||
    /\.(local|internal|localhost|home|lan|arpa|invalid|test)$/.test(url.hostname)
  )
    return;
  url.hash = "";
  return url;
}

export async function gameMetadata(request: Request) {
  if (request.method !== "POST") return privateJson({}, 405);
  let url = publicAddress(request.headers.get("X-Game-URL"));
  const signal = AbortSignal.timeout(4000);
  try {
    for (let i = 0; i < 4 && url; i++) {
      const page = await upstreamFetch(
        url,
        {
          redirect: "manual",
          signal,
          headers: { Accept: "text/html" },
        },
        "preview:",
      );
      if (page.status >= 300 && page.status < 400) {
        await page.body?.cancel();
        url = publicAddress(page.headers.get("location"), url);
        continue;
      }
      if (!page.ok || !page.headers.get("content-type")?.toLowerCase().startsWith("text/html")) {
        await page.body?.cancel();
        return privateJson({});
      }
      return privateJson(await preview(page, url, signal));
    }
  } catch {
    // A missing preview should never prevent saving a bookmark.
  }
  return privateJson({});
}

async function preview(page: Response, base: URL, signal: AbortSignal) {
  let manifest: URL | undefined;
  const tags = new Map<string, string>();
  let icon: string | undefined;
  let done = false;
  const html = new HTMLRewriter()
    .on("meta", {
      element(el) {
        const key = (el.getAttribute("property") || el.getAttribute("name"))?.toLowerCase();
        const value = el.getAttribute("content")?.trim();
        if (key && value && !tags.has(key)) tags.set(key, value);
      },
    })
    .on("link", {
      element(el) {
        if (el.getAttribute("rel")?.toLowerCase() === "manifest")
          manifest ??= publicAddress(el.getAttribute("href"), base);
        if (/\bicon\b/i.test(el.getAttribute("rel") ?? ""))
          icon ??= publicAddress(el.getAttribute("href"), base)?.href;
      },
    })
    .on("body", {
      element() {
        done = true;
      },
    })
    .transform(page);
  const reader = html.body?.getReader();
  if (reader) {
    try {
      let bytes = 0;
      while (!done && bytes < 256 * 1024) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
      }
    } finally {
      await reader.cancel();
    }
  }
  const art = [
    "og:image:secure_url",
    "og:image",
    "og:image:url",
    "twitter:image",
    "twitter:image:src",
  ]
    .map((key) => publicAddress(tags.get(key) ?? null, base)?.href)
    .find(Boolean);
  const description =
    tags.get("og:description") ?? tags.get("twitter:description") ?? tags.get("description");
  const appIcon =
    !art && manifest ? await manifestArtwork(manifest, signal).catch(() => undefined) : undefined;
  return { art: art ?? appIcon, icon, description: description?.slice(0, 800) };
}

async function manifestArtwork(url: URL, signal: AbortSignal) {
  const response = await upstreamFetch(url, { signal, redirect: "manual" }, "preview:");
  if (!response.ok || !response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (text.length + value.length > 128 * 1024) return;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
  return largestIcon(JSON.parse(text + decoder.decode())?.icons, url);
}

export function largestIcon(icons: unknown, base: URL) {
  if (!Array.isArray(icons)) return;
  let best: string | undefined;
  let size = 127;
  for (const icon of icons) {
    if (typeof icon?.src !== "string" || typeof icon.sizes !== "string") continue;
    const url = publicAddress(icon.src, base);
    if (!url) continue;
    for (const match of icon.sizes.matchAll(/\b(\d+)x(\d+)\b/gi)) {
      const shortest = Math.min(+match[1], +match[2]);
      if (shortest > size) {
        size = shortest;
        best = url.href;
      }
    }
  }
  return best;
}
