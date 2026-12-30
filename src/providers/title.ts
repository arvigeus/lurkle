import { archiveBookId } from "../lib/bookIds";
import { appleAudioRef } from "../sources/appleAudiobooks";
import type { Title, Book } from "../media";
import {
  resolveTemplate,
  sameProvider,
  type Provider,
  type ProviderSpace,
  type TemplateValues,
} from "./provider";

interface Episode {
  season?: number;
  episode?: number;
}

export function providerSpaceOf(item: Title | Book): ProviderSpace {
  if (item.kind === "book" && item.id.startsWith("subscription-")) return "periodicals";
  if (item.kind === "book")
    return appleAudioRef(item.id)
      ? "audiobooks"
      : item.id.startsWith("manga-")
        ? "manga"
        : (archiveBookId(item.id)?.shelf ?? "books");
  return item.ref.source === "anime"
    ? item.space === "movies"
      ? "animeMovies"
      : "animeSeries"
    : item.space;
}

export function templateValues(
  item: Title | Book,
  ids: Partial<TemplateValues>,
  at: Episode,
): TemplateValues {
  if (item.kind === "book")
    return {
      title: item.name,
      id: archiveBookId(item.id)?.identifier ?? item.id,
      anilistId: item.id.startsWith("manga-") ? Number(item.id.slice(6)) : undefined,
      series: false,
      isbn: item.isbn,
      archiveId: item.archiveId,
      gutenbergId: item.gutenbergId ?? ids.gutenbergId,
      standardEbooksId: item.standardEbooksId ?? ids.standardEbooksId,
      artist: item.author,
    };
  return {
    title: item.name,
    id: item.ref.id,
    series: item.space === "series",
    imdbId: ids.imdbId ?? item.imdbId ?? (item.ref.source === "imdb" ? item.ref.id : undefined),
    tmdbId: ids.tmdbId ?? item.tmdbId ?? (item.ref.source === "tmdb" ? item.ref.id : undefined),
    malId: item.ref.source === "anime" ? item.ref.id : item.malId,
    anilistId: ids.anilistId ?? item.anilistId,
    season: item.space === "series" ? at.season : undefined,
    episode: item.space === "series" ? at.episode : item.ref.source === "anime" ? 1 : undefined,
  };
}

export function matchesSpace(p: Provider, space: ProviderSpace) {
  return (
    p.space === space ||
    (p.space === "anime" && (space === "animeMovies" || space === "animeSeries"))
  );
}

export function episodeTarget(
  title: Title,
  ids: Partial<TemplateValues>,
  position: Required<Episode>,
  providers: Provider[],
  selected?: Provider,
) {
  const values = templateValues(title, ids, position);
  for (const provider of providers) {
    if (
      !matchesSpace(provider, providerSpaceOf(title)) ||
      (selected && !sameProvider(provider, selected))
    )
      continue;
    try {
      return { provider, url: resolveTemplate(provider.url, values) };
    } catch (error) {
      if (selected) throw error;
      // Skip templates that need identifiers this title doesn't have.
    }
  }
}
