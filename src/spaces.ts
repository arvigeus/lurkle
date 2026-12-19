// The spaces of the app. Each has an address, such as /movies.
export const SPACES = [
  "movies",
  "series",
  "music",
  "books",
  "radio",
  "television",
  "games",
] as const;
export type Space = (typeof SPACES)[number];

/** Spaces whose items open a title page. */
export const TITLE_SPACES = ["movies", "series", "books"] as const;
export type TitleSpace = (typeof TITLE_SPACES)[number];

export const BROADCAST_SPACES = ["radio", "television"] as const;
export type BroadcastSpace = (typeof BROADCAST_SPACES)[number];

export const SPACE_LABEL: Record<Space, string> = {
  movies: "Movies",
  series: "Series",
  music: "Music",
  books: "Books",
  radio: "Radio",
  television: "Television",
  games: "Games",
};

export const isSpace = (value: string | undefined): value is Space =>
  (SPACES as readonly string[]).includes(value ?? "");
export const isTitleSpace = (value: string | undefined): value is TitleSpace =>
  (TITLE_SPACES as readonly string[]).includes(value ?? "");
export const isFilmSpace = (value: string | undefined): value is "movies" | "series" =>
  value === "movies" || value === "series";
