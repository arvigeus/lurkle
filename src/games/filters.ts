import { choices, select } from "../browse/fields";
import type { Filters } from "../sources/types";
import type { Game } from "./catalog";

export const installed = (game: Game) => !!(game.file || game.url);

function tags(value?: string) {
  return (
    value
      ?.split("/")
      .map((part) => part.trim())
      .filter(Boolean) ?? []
  );
}

export function gameFields(games: () => Iterable<Game>) {
  // Collect choices only when the dialog opens. Catalogs may still be loading.
  const options = (key: "region" | "language") => async () => {
    const values = new Set<string>();
    for (const game of games()) {
      for (const tag of tags(game[key])) values.add(tag);
    }
    return choices([...values].sort((a, b) => a.localeCompare(b)));
  };
  return [
    select(
      "installation",
      "Installation",
      [
        { value: "installed", label: "Installed" },
        { value: "missing", label: "Not installed" },
      ],
      "All games",
    ),
    select("region", "Region", options("region")),
    select("language", "Language", options("language")),
  ];
}

export function matchesGame(game: Game, filters: Filters) {
  return (
    (!filters.installation || installed(game) === (filters.installation === "installed")) &&
    (!filters.region || tags(game.region).includes(filters.region)) &&
    (!filters.language || tags(game.language).includes(filters.language))
  );
}
