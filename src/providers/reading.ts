import type { Book } from "../media";
import { resolveTemplate, type Provider } from "./provider";
import { providerSpaceOf, templateValues } from "./title";

export function readingProviderName(book: Book) {
  if (book.id.startsWith("subscription-")) return book.author ?? "Publisher";
  return providerSpaceOf(book) === "manga" ? "MangaDex" : "Internet Archive";
}

// The built-in reader already has exact pages for these catalog search links.
export function duplicatesReader(book: Book, provider: Provider) {
  if (provider.mode !== "link") return false;
  if (provider.space === "manga") return provider.url === "https://mangadex.org/titles?q={title}";
  if (
    book.reader &&
    (provider.url === book.reader || provider.url === "https://archive.org/details/{id}")
  )
    return true;
  return (
    !!book.reader &&
    provider.url.startsWith("https://archive.org/search?") &&
    provider.url.includes("{title}")
  );
}

export function searchesReadingPart(provider: Provider) {
  return (
    provider.url.includes("{title}") && /\/search[/?]|[?&](s|q|query|keyword)=/.test(provider.url)
  );
}

export function readingPartUrl(book: Book, provider: Provider, part: string) {
  const values = templateValues(book, {}, {});
  if (part && searchesReadingPart(provider)) {
    const title = book.name.toLowerCase();
    values.title = part.toLowerCase().startsWith(title) ? part : book.name + " " + part;
  }
  return resolveTemplate(provider.url, values);
}

export function builtinSearch(book: Book): Provider | undefined {
  if (book.id.startsWith("subscription-")) return;
  const space = providerSpaceOf(book);
  return {
    space,
    name: readingProviderName(book),
    mode: "link",
    url:
      space === "manga"
        ? "https://mangadex.org/titles?q={title}"
        : "https://archive.org/search?query={title}",
  };
}

/** Prefer the selected search service, then another configured catalog before a broad Archive search. */
export function gapProvider(book: Book, providers: Provider[], preferred?: Provider): Provider {
  const space = providerSpaceOf(book);
  const candidates = preferred ? [preferred, ...providers] : providers;
  for (const provider of candidates) {
    if (
      provider.space !== space ||
      !searchesReadingPart(provider) ||
      (provider !== preferred && duplicatesReader(book, provider))
    )
      continue;
    try {
      readingPartUrl(book, provider, "1");
      return provider;
    } catch {
      // A provider can require an identifier this book doesn't have.
    }
  }
  return {
    space,
    name: "Internet Archive",
    mode: "link",
    url: "https://archive.org/search?query={title}",
  };
}
