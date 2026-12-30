import { archiveBookId } from "../lib/bookIds";
import { appleAudioRef } from "../sources/appleAudiobooks";
import type { Title, Book } from "../media";
import type { Provider, ProviderSpace, TemplateValues } from "./provider";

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
    imdbId: ids.imdbId ?? item.imdbId,
    tmdbId: ids.tmdbId ?? item.tmdbId,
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
