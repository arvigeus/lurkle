// Services that take a key, and the page where people get one.
import { browserRegion } from "../lib/locale";
import type { Recording } from "../media";

export const SERVICES = [
  {
    key: "freesound",
    name: "Freesound",
    hint: "API key",
    page: "https://freesound.org/apiv2/apply",
  },
  {
    key: "tmdb",
    name: "TMDB",
    hint: "Key or token",
    page: "https://www.themoviedb.org/settings/api",
  },
  { key: "omdb", name: "OMDb", hint: "API key", page: "https://www.omdbapi.com/apikey.aspx" },
  { key: "mdblist", name: "MDBList", hint: "API key", page: "https://mdblist.com/preferences/" },
  { key: "mal", name: "MyAnimeList", hint: "Client ID", page: "https://myanimelist.net/apiconfig" },
  {
    key: "watchmode",
    name: "Watchmode",
    hint: "API key",
    page: "https://api.watchmode.com/requestApiKey/",
  },
  {
    key: "opensubtitles",
    name: "OpenSubtitles",
    hint: "API key",
    page: "https://www.opensubtitles.com/en/consumers",
  },
  {
    key: "igdbClientId",
    name: "IGDB client ID",
    hint: "Twitch client ID",
    page: "https://dev.twitch.tv/console/apps",
  },
  {
    key: "igdbClientSecret",
    name: "IGDB secret",
    hint: "Twitch client secret",
    page: "https://dev.twitch.tv/console/apps",
  },
] as const;

export type ServiceKey = (typeof SERVICES)[number]["key"];
export type Keys = Partial<Record<ServiceKey, string>>;

export interface Settings {
  keys: Keys;
  /** ISO 3166-1 code of the streaming services a title page lists, and the default music chart. */
  region: string;
  /** YouTube Music playlist that replaces the chart, or "". */
  playlist: string;
  /** Whether the YouTube video shows while music plays. */
  videoVisible: boolean;
  shuffle: boolean;
  repeat: boolean;
  /** Layers and recordings shown on the ambient screen. Undefined uses the defaults. */
  ambientPins?: (number | Recording)[];
}

/** YouTube's rules for embeds ask for a visible player, so the video shows until hidden. */
export const DEFAULT_SETTINGS: Settings = {
  keys: {},
  region: browserRegion(),
  playlist: "",
  videoVisible: true,
  shuffle: false,
  repeat: false,
};

const PLAYLIST_ID = /^(?:VL)?((?:PL|RDCLAK5uy_|OLAK5uy_)[\w-]{8,60})$/;

/** Playlist ID from an ID or a YouTube link. "" when there is none. */
export function playlistId(value: string): string {
  let id = value.trim();
  try {
    id = new URL(id).searchParams.get("list") ?? "";
  } catch {
    // Not a link: treat the value as an ID.
  }
  return PLAYLIST_ID.exec(id)?.[1] ?? "";
}
