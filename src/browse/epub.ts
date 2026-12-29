import { unzipSync } from "fflate";

// Follow the package spine, not ZIP order. Never mount publisher markup or fetch its URLs.
export async function readEpub(file: Blob) {
  let remaining = 32 * 1024 * 1024;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter({ name, originalSize }: { name: string; originalSize: number }) {
      if (!/\.(?:xml|opf|x?html?)$/i.test(name)) return false;
      remaining -= originalSize;
      if (remaining < 0) throw new Error("EPUB text too large");
      return true;
    },
  });
  const parser = new DOMParser();
  const decoder = new TextDecoder();
  function xml(path: string) {
    const data = files[path];
    if (!data) throw new Error("Missing EPUB document");
    const doc = parser.parseFromString(decoder.decode(data), "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("Invalid EPUB document");
    return doc;
  }

  const container = xml("META-INF/container.xml");
  const path = container.querySelector("rootfile")?.getAttribute("full-path");
  if (!path) throw new Error("Missing EPUB package");
  const packageDoc = xml(path);
  const manifest = new Map<string, string>();
  for (const item of Array.from(packageDoc.querySelectorAll("manifest > item"))) {
    const href = item.getAttribute("href");
    if (!href || !item.id) continue;
    const url = new URL(href, `https://epub.invalid/${path}`);
    if (url.origin === "https://epub.invalid") {
      manifest.set(item.id, decodeURIComponent(url.pathname.slice(1)));
    }
  }

  const chapters: string[] = [];
  const seen = new Set<string>();
  for (const ref of Array.from(packageDoc.querySelectorAll("spine > itemref"))) {
    const chapter = manifest.get(ref.getAttribute("idref") ?? "");
    if (!chapter || seen.has(chapter) || !/\.x?html?$/i.test(chapter)) continue;
    seen.add(chapter);
    const body = xml(chapter).querySelector("body");
    if (!body) continue;
    body.querySelectorAll("script, style, [hidden]").forEach((node) => node.remove());
    body.querySelectorAll("p, div, li, h1, h2, h3, h4, h5, h6, br, tr").forEach((block) => {
      block.after("\n\n");
    });
    const text = body.textContent?.trim().replace(/\n\s*\n/g, "\n\n");
    if (text) chapters.push(text);
  }
  const metadata = packageDoc.querySelector("metadata");
  function value(tag: string) {
    return metadata?.querySelector(tag)?.textContent?.trim() || undefined;
  }
  return {
    text: chapters.join("\n\n\n"),
    name: value("title"),
    author: value("creator"),
    year: value("date")?.match(/^\d{4}/)?.[0],
    language: value("language"),
    description: value("description")?.slice(0, 4000),
  };
}
