import { getJson } from "../lib/http";
import type { Game } from "./catalog";

export const collections = {
  internetarcade: "Internet Arcade",
  softwarelibrary_msdos_games: "MS-DOS",
};

export function archiveSource(game: Game) {
  if (game.id.startsWith("internetarcade:")) return "internetarcade";
  if (game.id.startsWith("softwarelibrary_msdos_games:")) return "softwarelibrary_msdos_games";
}

// Only embed catalog games with a matching Archive URL, including restored favorites.
export function archivePlayer(game: Game) {
  const source = archiveSource(game);
  if (!source || game.system !== "Web") return;
  const id = game.id.slice(source.length + 1);
  if (/^[\w-][\w.-]*$/.test(id) && game.url === "https://archive.org/details/" + id)
    return "https://archive.org/embed/" + id;
}

export async function archiveGames(
  collection: keyof typeof collections,
  signal: AbortSignal,
): Promise<Game[]> {
  const params = new URLSearchParams({
    q:
      "collection:" +
      collection +
      " AND mediatype:software AND emulator:* AND -access-restricted-item:true",
    output: "json",
    rows: "10000",
    "sort[]": "downloads desc",
  });
  params.append("fl[]", "identifier");
  params.append("fl[]", "title");
  const { response } = await getJson<{
    response: { docs: { identifier: string; title: string }[] };
  }>("https://archive.org/advancedsearch.php?" + params, { signal });
  return response.docs.flatMap(({ identifier, title }) =>
    typeof title === "string" &&
    title.trim() &&
    typeof identifier === "string" &&
    /^[\w-][\w.-]*$/.test(identifier)
      ? [
          {
            system: "Web",
            id: collection + ":" + identifier,
            title: title.trim(),
            url: "https://archive.org/details/" + identifier,
            art: "https://archive.org/services/img/" + identifier,
          },
        ]
      : [],
  );
}

// Local bookmarks and subscribed links take precedence over catalog cards.
export function webExtras(games: Game[], library: Game[]) {
  const urls = new Set(library.map((g) => g.url));
  const ids = new Set(library.map((g) => g.id));
  const extras = new Map<string, Game>();
  for (const game of games) {
    if (ids.has(game.id) || urls.has(game.url)) continue;
    urls.add(game.url);
    extras.set(game.id, game);
  }
  return extras;
}
