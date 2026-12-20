# Feature inventory

The checklist for the reimplementation. Each row is one product capability, how it is
classified, and where it stands. "Legacy" means the earlier Lurkle, used as the
specification.

Status: `done` (built and seen working in a browser), `built` (built, not tried in a
browser: it needs a key that wasn't available, a Windows machine or an install prompt,
or it was covered only by unit tests), `dropped` (deliberately not reimplemented, with
the reason).

## Spaces and browsing

| Capability                                                           | Class      | Status  | Notes                                                                                       |
| -------------------------------------------------------------------- | ---------- | ------- | ------------------------------------------------------------------------------------------- |
| Seven spaces: Movies, Series, Music, Books, Radio, Television, Games | essential  | done    | One route each, `/movies` … `/games`. `/` opens Movies                                      |
| Movies without a key: Cinemeta popular list and search               | essential  | done    | Carries IMDb IDs that providers need                                                        |
| Series without a key: TVmaze list and search                         | essential  | done    | TVmaze pages are ranges of 250 IDs with gaps                                                |
| Movies and Series with a TMDB key: discover and search               | essential  | built   | v4 token as a bearer header, v3 key as `api_key`                                            |
| Search with an OMDb key when there is no TMDB key                    | useful     | built   | Also answers when TMDB fails                                                                |
| Anime catalog for Movies and Series: AniList                         | essential  | done    | Chosen per space, remembered                                                                |
| Anime from MyAnimeList's official API with a client ID               | useful     | built   | Through `/api/mal`; only for selections it can answer                                       |
| Books: Open Library search, filters, public scans                    | essential  | done    | Heading switches between all books and Internet Archive scans; "Read scan" in the Read menu |
| Author tab: biography and works as a grid                            | improved   | done    | The author's 60 most published works                                                        |
| Filters per catalog, with sort                                       | essential  | done    | Fields depend on the catalog in use                                                         |
| Country picker in the toolbar                                        | improved   | done    | Music: chart country. Series: country of origin with TVmaze or TMDB (TMDB untried)          |
| Filters, search and catalog choice in the address                    | improved   | done    | Legacy kept them in memory and IndexedDB; the address makes Back and sharing work           |
| Last filters of each space remembered                                | useful     | done    | The space links in the header carry them                                                    |
| Infinite scroll, with a bound on empty pages                         | essential  | done    | Client-side filters can empty whole pages: 4 load by themselves, then "Keep searching"      |
| Favorites view per space, with search                                | essential  | done    |                                                                                             |
| Hover text on cards (genres, rating, synopsis)                       | useful     | done    |                                                                                             |
| GPUI canvas renderer                                                 | obsolete   | dropped | 3.4 MB optional renderer, invisible to assistive technology                                 |
| Global request progress bar                                          | incidental | dropped | Replaced by loading states where the wait happens                                           |

## Title pages (movies, series, books)

| Capability                                                                                 | Class      | Status  | Notes                                                               |
| ------------------------------------------------------------------------------------------ | ---------- | ------- | ------------------------------------------------------------------- |
| Addresses: `/movies/tt…`, `/movies/tmdb-…`, `/series/82`, `/series/anime-…`, `/books/OL…W` | essential  | done    | Title opens over the grid; Back returns to the same scroll position |
| Backdrop, logo, facts line, synopsis, credits, countries as flags                          | essential  | done    |                                                                     |
| Scores: TMDB, MyAnimeList, IMDb, Rotten Tomatoes, Metacritic                               | essential  | done    | OMDb and MDBList keys; Jikan for public MAL scores                  |
| Watch online: providers and own links in one menu                                          | essential  | done    |                                                                     |
| Trailers (YouTube links)                                                                   | useful     | done    |                                                                     |
| Tabs: Overview, Episodes, Cast & crew, Collections, Services, Subtitles, Spoilers          | essential  | done    | Each tab only where its data can exist                              |
| TMDB credits by role, newest first                                                         | useful     | built   |                                                                     |
| Episodes: TMDB, TVmaze, OMDb, anime via animap/Kitsu                                       | essential  | done    |                                                                     |
| Episodes for IMDb-only series from Cinemeta                                                | improved   | done    | Legacy showed none without an OMDb key                              |
| Services: Watchmode, TMDB/JustWatch, official site                                         | useful     | built   |                                                                     |
| Subtitles from OpenSubtitles                                                               | useful     | built   |                                                                     |
| Spoilers: Wikipedia plot section                                                           | useful     | done    | Rendered only as text                                               |
| Books: Author and Editions tabs                                                            | useful     | done    |                                                                     |
| Image gallery lightbox, keys and swipe                                                     | useful     | built   |                                                                     |
| Tab, season and episode in the address                                                     | improved   | done    | Legacy kept them in history state                                   |
| Refresh button                                                                             | incidental | dropped | Retry appears where a section failed                                |

## Providers and links

| Capability                                                                                    | Class     | Status  | Notes                                                       |
| --------------------------------------------------------------------------------------------- | --------- | ------- | ----------------------------------------------------------- |
| URL templates with placeholders and `{kind:a\|b}`                                             | essential | done    | HTTPS only, no credentials, values encoded                  |
| Movies, Series, Anime (shared or split), Books, Music; external, embedded and direct playback | essential | done    | Media file extensions always play directly                  |
| Import and export providers in partial backups                                                | essential | done    | Select Playback providers in Export                         |
| Subscribed provider list by URL, hourly refresh, keeps last copy                              | essential | built   | Own providers first, duplicates dropped                     |
| Links for one title                                                                           | essential | done    | Match by catalog key, TMDB or IMDb ID; anime by MAL ID only |
| "Player page" mode alias, `.lurkle` files                                                     | obsolete  | dropped | Old names                                                   |

## Games

| Capability                  | Class     | Status | Notes                                                                |
| --------------------------- | --------- | ------ | -------------------------------------------------------------------- |
| Catalog, search and filters | essential | done   | Libretro releases, system, installation, region and language         |
| Game overview and Setup     | essential | done   | Hasheous lookup, artwork, file formats and firmware guidance         |
| IGDB enrichment             | useful    | built  | Optional Twitch credentials for details, screenshots and video links |
| Local ROMs and firmware     | essential | built  | EmulatorJS, separate BIOS storage per system and offline caching     |
| Web games                   | useful    | built  | HTTPS bookmarks with optional previews                               |
| Play menu                   | essential | done   | Import a ROM or select a matching game provider                      |
| RomM and direct downloads   | useful    | built  | Remote lookup and temporary files, tested with mocked responses      |

## Music

| Capability                                                             | Class     | Status  | Notes                                                  |
| ---------------------------------------------------------------------- | --------- | ------- | ------------------------------------------------------ |
| YouTube Music through `/api/music`: chart, search, genres, collections | essential | done    | Fixed lookups, validated, cached at the edge           |
| Artists, albums and playlists open in place; Back returns              | essential | done    | Collection in the address, so the browser's Back works |
| Queue with shuffle, repeat, auto-advance and failure skipping          | essential | done    |                                                        |
| Playback continues across spaces                                       | essential | done    | Player lives in the shell                              |
| Show or hide the video, remembered                                     | essential | done    | Shown by default, YouTube embed rules                  |
| Music playlist setting replaces the chart                              | useful    | built   |                                                        |
| A Music Direct stream provider plays every song                        | useful    | built   |                                                        |
| Matching old favorites to YouTube videos                               | obsolete  | dropped | Legacy storage migration                               |

## Radio and Television

| Capability                                                     | Class     | Status  | Notes                                              |
| -------------------------------------------------------------- | --------- | ------- | -------------------------------------------------- |
| Radio Browser stations, variants merged into one row           | essential | done    | Merge also across pages                            |
| TV channels from iptv-org, joined at build time                | essential | done    | Falls back to joining live datasets in the browser |
| Country picker with flags, "No country"                        | essential | done    |                                                    |
| Radio genre tags, TV language and category filters             | essential | done    |                                                    |
| Stream quality picker per row                                  | essential | done    | Plain text when there is one stream                |
| HTTP-only stations and channels listed                         | improved  | done    | Marked HTTP and ordered after HTTPS streams        |
| Playback in the bar; TV video window; hls.js only where needed | essential | done    |                                                    |
| Open stream in a new tab; M3U playlist for VLC or mpv          | essential | done    |                                                    |
| Standalone `player.html`                                       | obsolete  | dropped | Unreachable in legacy: `playerLink` had no callers |

## Settings, storage, privacy

| Capability                                                       | Class     | Status  | Notes                                                        |
| ---------------------------------------------------------------- | --------- | ------- | ------------------------------------------------------------ |
| Keys: TMDB, OMDb, MDBList, MyAnimeList, Watchmode, OpenSubtitles | essential | done    | Saved locally and included in Services backups               |
| Music playlist                                                   | essential | done    |                                                              |
| Streaming region                                                 | essential | built   | The browser's country, or the one chosen on the Services tab |
| Provider editor                                                  | essential | done    |                                                              |
| Private backup export and import                                 | useful    | built   | Choose any of seven sections, all selected by default        |
| Clear all                                                        | essential | built   |                                                              |
| Storage unavailable or corrupted: defaults and a notice          | essential | done    | Each stored value is validated on read                       |
| Migrations of older settings                                     | obsolete  | dropped | No legacy storage compatibility                              |

## Addresses from other sites

| Capability                                                                        | Class    | Status  | Notes                      |
| --------------------------------------------------------------------------------- | -------- | ------- | -------------------------- |
| IMDb, TMDB, TVmaze, MyAnimeList, Open Library, Goodreads, WorldCat, YouTube paths | useful   | done    | Unknown paths go to Movies |
| Apple chart IDs and `#title/` addresses                                           | obsolete | dropped | Legacy addresses           |

## App

| Capability                                             | Class     | Status  | Notes                            |
| ------------------------------------------------------ | --------- | ------- | -------------------------------- |
| Installable PWA, offline shell, update prompt          | essential | done    |                                  |
| Install button in Settings                             | useful    | built   |                                  |
| Windows flag font, loaded only where flags are missing | useful    | built   |                                  |
| Keyboard: `/` search, Escape closes                    | useful    | done    |                                  |
| Responsive layout with bottom navigation on phones     | essential | done    |                                  |
| Netlify and Vercel deployment                          | obsolete  | dropped | Cloudflare Workers static assets |
