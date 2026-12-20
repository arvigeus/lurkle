# Architecture

Lurkle is a static single-page app with a small Cloudflare Worker beside it. The browser
talks to most catalogs directly. The Worker handles selected lookups, web game
previews and the isolated emulator page.

## Parts

| Part          | Where                  | Runs                                       |
| ------------- | ---------------------- | ------------------------------------------ |
| App           | `src/`                 | In the browser, from static assets         |
| Worker        | `server/`              | On Cloudflare, only for `/api/*`           |
| Build plugins | `build/`               | At build time: TV channels, service worker |
| Size script   | `scripts/size.ts`      | By hand, after a build                     |
| Config        | `cloudflare.config.ts` | Worker name, entry, asset handling         |
| Headers       | `public/_headers`      | CSP and caching of static assets           |

## The app

### Domain

`src/media.ts` defines what the app shows, whatever catalog it came from:

| Type              | What it is                                              | Identity                                  |
| ----------------- | ------------------------------------------------------- | ----------------------------------------- |
| `Title`           | A movie or series                                       | Space and `TitleRef` (catalog and its ID) |
| `Book`            | An Open Library work                                    | Work ID, such as `OL45804W`               |
| `Track`           | A YouTube Music song                                    | Video ID                                  |
| `MusicCollection` | An artist, album or playlist                            | Type and ID                               |
| `Broadcast`       | A radio station or TV channel, with one or more streams | Space and a station or channel key        |

`TitleRef` is a union of `tmdb`, `imdb`, `tvmaze` and `anime`. Numeric IDs overlap
between catalogs, so the catalog is part of a title's identity. `itemKey` gives every
item one stable key. Favorites, links and the playing row use it.

Other unions:

| Type         | Cases                                                       |
| ------------ | ----------------------------------------------------------- |
| `NowPlaying` | `track`, `broadcast`, `video`                               |
| `Resolved`   | `found`, `redirect`, `missing` (what a title address names) |
| `FeedStatus` | `loading`, `idle`, `end`, `stalled`, `error`                |
| `Field`      | `select`, `number`, `text`, `tags` (filter fields as data)  |

### State lives in the address

Filters, search, catalog choice, the open title, its tab, season and episode, and the
open music collection are all in the URL. Back, Forward, reload and sharing work without
any saved state.

The title page is a child route of its space (`/movies/:id` inside `/movies`). It opens
over the grid, so closing it returns to the same list, pages and scroll position.

Each space remembers its last address. The header links carry it, so Movies reopens with
the last filters.

### Loading data

- `lib/fetching.ts` `createFetch(load)`: a memo whose value is a promise. Solid shows it
  under the nearest `<Loading>` and reports errors to `<Errored>`. A new run aborts the
  previous request.
- `browse/feed.ts` `createFeed(load, options)`: one paged list. A view creates a new feed
  for each selection, keyed by the request, and disposing the old one cancels its request.
- `ui/Status.tsx` `Section`: a `Loading` and an `Errored` boundary with a Retry button.

Catalog modules in `src/sources/` turn each service's answers into domain items. They
are plain async functions that take an `AbortSignal`. Each loads as its own chunk when a
selection or a title page needs it.

### App-wide state

`app/context.ts` `createApp` holds everything that outlives a page:

- settings, keys and providers (`settings/state.ts`)
- favorites (`library/favorites.ts`) and links for one title (`library/links.ts`)
- notices
- the player (`playback/player.ts`), so playback continues across spaces
- each space's last address

There is no state library: signals in one context object.

### Storage

`storage.ts` keeps each concern under its own IndexedDB key, through `idb-keyval`. Saving
favorites never rewrites the settings.

Every value is validated with Valibot on read (`schemas.ts`). A missing or damaged value
falls back to its default, and a notice says so. Favorites are checked one by one, so one
damaged favorite costs only itself. Storage loads before the first render, because saved
keys decide which catalogs answer.

### Games

`games/catalog.ts` indexes libretro No-Intro releases by SHA-1. NES cartridges
use the payload without the 16-byte iNES header. The playable release supplies
the CRC for metadata. `games/library.ts` keeps bookmarks and imported files in
IndexedDB. Firmware lives in a separate store, keyed by system. A web game uses
a UUID and opens its saved HTTPS URL.

Opening a ROM page starts libretro and Hasheous lookups independently.
`games/enrichment.ts` caches up to 100 results in memory per settings key set.
Leaving the page cancels enrichment. The Play menu filters providers by
platform before resolving templates. RomM lookup and direct ROM downloads
run in the browser. The downloaded file goes to the player without an
IndexedDB write.

### Playback

| What                      | How                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Local and downloaded ROMs | EmulatorJS in a same-origin frame. DOS and PSP use a separate isolated tab with a one-time BroadcastChannel. |
| Songs                     | One YouTube embed (`youtube-nocookie.com`), created at the first song                                        |
| A Music stream provider   | The provider's address, played in an `<audio>` element                                                       |
| Radio and TV              | `<audio>` or `<video>`; hls.js only where the browser can't play HLS itself                                  |
| Provider streams          | A dialog with a `<video>` element                                                                            |

`PlayerBar`, `VideoDialog` and hls.js are lazy. The player state is in the app context,
the elements in the bar.

### Providers

A provider is an address template, such as `https://example.org/watch/{imdbId}`.
`providers/provider.ts` fills it for one title, encoding each value, and refuses anything
that isn't an HTTPS address without credentials. See [providers.md](providers.md).

## The Worker

The Worker runs only for `/api` and `/api/*`. Every other path is a static asset, and
unknown paths get `index.html` for the app's router.

| Endpoint                  | Purpose                                                    | What it accepts                                                             |
| ------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------- |
| `GET /api/music`          | YouTube Music sends no CORS headers                        | Five fixed views; each parameter checked by pattern                         |
| `POST /api/mal`           | MyAnimeList refuses the browser's preflight for its header | An anime ID, a search or a ranking, plus the client ID                      |
| `POST /api/game-details`  | Match a release through Hasheous and optionally query IGDB | SHA-1, optional CRC32 and optional Twitch credentials                       |
| `POST /api/game-metadata` | Extract a web game preview                                 | HTTPS URL in the X-Game-URL header, with redirects checked before following |
| `GET /api/game-player`    | Scope emulator permissions and isolation to one document   | File, core, checksum and optional BIOS delivered in the browser             |

The two game metadata endpoints return private, uncached responses.
Only the web preview endpoint fetches a caller-supplied URL. The emulator
document bypasses the API rate limiter. The remaining endpoints share the
same rate limit policy, keyed by path and client IP.

`parseMusicRequest` returns a canonical cache key built only from the validated parameters. Unknown or
reordered parameters can't create cache entries.

Music answers are public and cached at the edge: one hour for lists, one day for
genres. MyAnimeList answers carry the person's client ID, so they are `private,
no-store`, and the Worker neither caches nor logs the ID. Upstream redirects are not
followed. Errors log only the error's name.

## Build

| Plugin                   | Output                                                                    |
| ------------------------ | ------------------------------------------------------------------------- |
| `build/channels.ts`      | `channels.json`: iptv-org channels, streams, feeds and logos, joined once |
| `build/serviceWorker.ts` | `sw.js`: precaches the build's scripts, styles and icons                  |

The service worker serves navigations from the network, falling back to the cached
shell offline. Hashed assets are served cache-first. hls.js, the flag font and
`channels.json` are cached after first use instead of up front. The player document and EmulatorJS assets
are cached on demand for offline use.

## Security

- Settings store keys locally. The Worker forwards the MyAnimeList ID to MAL
  and exchanges IGDB credentials with Twitch. It keeps an expiring token in
  memory keyed by a digest of both credentials. Hasheous receives only hashes.
  These requests refuse redirects and their responses bypass HTTP caches.
- Backups include API keys in plain text by default. For a public list, select only
  Playback providers and check the templates for private tokens.
- Imported provider files, provider lists and backups are validated before use. So is
  everything read from storage.
- Every address from a catalog, provider or file passes `secure` or `webLink`
  (`lib/url.ts`) before it reaches the page.
- HTML from catalogs is turned into plain text (`plainText`) and rendered as text.
- `public/_headers` sets a CSP: scripts from the site and YouTube's player API, frames
  from HTTPS origins for YouTube and configured players, no plugins, no framing of Lurkle.
  Embedded pages use a sandbox by default. A provider entry (including one from a
  subscription) can disable it for cross-origin frames. The shield overrides that
  setting for the current playback only.
- Keys in browser storage are readable by any script running on the page. The CSP
  narrows that, but it is not a protection against XSS, and Settings says so.
