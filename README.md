<p align="center">
  <img src="docs/screenshots/movies.webp" alt="Lurkle showing a grid of movie posters" width="100%">
</p>

# Lurkle

**One place to browse movies, series, anime, music, books, radio, TV and games.**

Lurkle is a media center that runs in your browser. It brings free public
catalogs together in one interface and remembers your favorites. When you pick
something, it sends you to the sites and servers you chose. You don't need a Lurkle
account. Your favorites and settings live in your browser.

**Try swapping the domain.** Say you're reading about _The Matrix_ on IMDb.
Replace the domain with the address of [your copy of Lurkle](#run-your-own)
and keep the rest.

```text
https://www.imdb.com/title/tt0133093/
https://lurkle.arvigeus.workers.dev/title/tt0133093/
```

The same movie opens in Lurkle, with the links you chose. This works with
[other sites](#links-from-other-sites) too.

- **Seven spaces, one interface.** Movies and Series (both with anime catalogs), Music,
  Books, Radio, Television and Games. Each has search, filters and favorites, on a
  desktop or a phone.
- **Works without sign-ups.** Every space starts with a free catalog. Add keys
  for TMDB and others when you want more detail.
- **Your own sources.** Lurkle doesn’t host movies or series. _Providers_ are
  links you add, such as your own media server, a streaming service or a
  library. You can share them as a JSON file or a link.
- **Music that keeps playing** while you browse, from the YouTube Music catalog.
  Start with a chart or your own playlist. Lurkle remembers shuffle and repeat.
- **Thousands of radio stations and TV channels** from Radio Browser and
  iptv-org.
- **Installable.** Add it to your home screen or desktop, where it opens in its
  own window. You can reopen it offline, though catalogs need a connection.
- **Small.** The browser talks directly to most catalogs. A Cloudflare Worker
  handles YouTube Music, MyAnimeList, game metadata and the emulator page.

<table>
  <tr>
    <td><img src="docs/screenshots/title.webp" alt="Dune overview with trailer and provider controls"></td>
    <td><img src="docs/screenshots/music.webp" alt="Music chart with cover art, artists and track durations"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/settings.webp" alt="Settings for catalog services and playback providers"></td>
    <td align="center"><img src="docs/screenshots/phone.webp" alt="Series on a phone" height="260"></td>
  </tr>
</table>

## Spaces

| Space      | What it offers                                                                      |
| ---------- | ----------------------------------------------------------------------------------- |
| Movies     | Film catalogs, details and watch providers, with anime catalogs available.          |
| Series     | Series catalogs, episodes and watch providers, with anime catalogs available.       |
| Music      | YouTube Music, podcasts and live concert recordings.                                |
| Books      | Open Library, public scans, audiobooks, comics and manga.                           |
| Radio      | Radio Browser stations and layered ambient sounds.                                  |
| Television | iptv-org channels, stream playback and XMLTV program schedules.                     |
| Games      | A game catalog, local ROMs and web-game links. See the [game guide](docs/games.md). |

## Providers

To watch a movie, Lurkle needs to know _where_. A **provider** is a URL
template with placeholders that Lurkle fills in for the title you selected.

```text
https://www.imdb.com/title/{imdbId}/   →   https://www.imdb.com/title/tt1160419/
```

Playback providers appear under **Watch online** in the order you added
them. On a movie page, the button opens the first available provider. Use the
arrow beside it to choose another.

For Series and Anime Series, **Watch** opens **Episodes** and highlights
the last episode opened in this browser. Select an episode to play it.
Browsing seasons leaves the bookmark unchanged. Playback time is not tracked.
The arrow beside **Watch** lets you choose a provider. The first compatible
provider is checked by default.

Choose how each provider opens.

- **External link** opens the page in a new tab. This is the default.
- **Embedded player** opens a movie, series or anime player inside Lurkle.
  Select this mode in Settings or add `"embed": true` to that provider in
  your JSON list. If a trusted provider rejects sandboxing, add `"sandbox": false`
  to that entry or uncheck **Sandbox player** in Settings. If the player stays blank, use
  the arrow in the player header to open it in a new tab.
- **Direct stream** plays the address in Lurkle's own player. Use it for audio
  and video files or HLS streams from a server you control. Addresses ending in
  `.mp4`, `.mp3`, `.m3u8` and other media extensions always play this way.

### Live concerts

Choose **Live Concerts** in Music to search the [Live Music Archive](https://archive.org/details/etree)
by artist, concert or song. Shows appear newest first by performance date.
Song matches depend on the uploader’s metadata. Select a show to queue its
public MP3 tracks in Lurkle, or use the external link to open the Archive page.

Use **+** for your own concerts. Paste one HTTPS URL per line in performance
order. You can label a line with `Encore | https://…`. Expand a multipart show
and select any part to start there. Consecutive YouTube videos and direct audio
or video files play in order. For a full YouTube playlist, paste its playlist
page. Playlists, Vimeo and Archive pages open in separate embedded players.
Other pages open in a new tab. Select the pencil to rename, reorder or delete
a show. Personal concerts are saved in Favorites and included in its backups.

### Podcasts and ambient sounds

Choose **Podcasts** in the Music heading for regional charts and show search.
Open a show to filter up to 200 recent episodes. Star a show or an individual
episode to keep it in Podcasts favorites. The player remembers unfinished
episodes in this browser. Song providers, shuffle and repeat apply only to songs.

Choose **Ambient** in the Radio heading. Tap a sound or move its slider
to start a layer. Star the mix to save its levels in Ambient favorites. The
player pauses all layers together. Select **Edit mix** to return while browsing.
All ten default sounds, including thunder, are generated locally.
Pin a search result to keep it on the main screen. Unpinned sounds stay visible
while playing. Search for a removed sound to pin it again, or search for
[Café](https://freesound.org/people/Ultra-Edward/sounds/823831/) to add the
online recording without a Freesound key.

Search Ambient for short recordings from Wikimedia Commons. Add a Freesound
API key in Settings to include CC0 previews from Freesound. Searches go directly
to the services. Tap a recording to layer it, or its credit to see the source
and license. Clear the search to adjust all active layers together. Saved mixes
store links and levels, so online layers require a connection and can become
unavailable. Freesound's [free API terms](https://freesound.org/docs/api/terms_of_use.html)
cover noncommercial use.

### Books

**Audiobooks** opens the Apple Books chart. Charts and searches fall back to
the US store when the selected region has no matches. Open a listing for the
store link and your configured providers.

Enable **Internet Archive only** in Filters for public scans in Books or
LibriVox recordings in Audiobooks. Comics use the Internet Archive by default.

For Archive recordings, **Listen** resumes the audiobook in Lurkle at the saved
chapter and position. Select a row under **Chapters** to jump to a recording.
The player advances automatically. **Listening options** still includes the
Internet Archive page. Each catalog accepts its own external search providers
using `{title}` or direct links using the Archive identifier `{id}`.

**Read** opens public Internet Archive scans and Project Gutenberg text in
Lurkle. Use the arrows, swipe, or enter a page number. Zoom in to read small
print. For collections, use the volume picker. When both formats are available,
switch between **Scan** and **Plain text**. The reader remembers your last
format and saves separate page positions for each in this browser. Plain text
uses stable sections, so its page numbers differ from the printed edition.
Titles without supported public pages keep their external reading options.

Choose **Manga** in the Books heading to browse AniList without an API key.
Filter by genre, year, score or publication status. The Chapters tab lists
English releases from MangaDex matched by AniList ID. Hosted copies take
precedence over links to other sites. External releases open on the linked
site and are skipped when paging through hosted chapters. Manga starts in
right-to-left mode. Press Left or swipe right to advance. Use **RTL** to
switch direction. Lurkle remembers the chapter, page and direction per title
in this browser.

For manga, comics and periodicals, **Read** resumes the last release or
starts at the first available one. The built-in reader restores the page.
For PDFs and external links Lurkle remembers the release only. The arrow
beside **Read** opens the provider selector. **Auto** is the default and opens
known releases directly, including Archive scans and linked releases, and
searches only for missing entries. Choose a provider to override Auto for
the current title. Select a search provider
to search by title or enter a missing number or name above the list, even
when the original catalog is unavailable.

The list also checks up to 1,000 public Internet Archive text records across
collections for matching numbered releases and dated magazines. Matches
appear in the main reading list by number or date. Existing entries take
precedence when both sources list the same release. Inferred gaps appear in
sequence with a search label. Tap one to search the selected provider, the
first compatible alternative, or Internet Archive if no provider can search.
Page turns skip search rows. For a missing MangaDex page manifest the reader
tries up to two alternate releases, then an English Archive scan with a
matching title and unique chapter number. External search sites do not
report their results to Lurkle.

The **Read** menu includes Open Library and, when available, Internet Archive
scans, Project Gutenberg and Standard Ebooks. Add external links for other
services.

Books searches as you type. If you've configured reading providers that accept
search terms, choose one under **Search on…** to open its results in a new tab.
Pressing **Enter** searches only in Lurkle.

### Add providers

There are three ways to add providers in **Settings**.

1. **By hand.** Under **Playback providers**, select **+ Add provider**, then pick the space and the mode,
   and enter a name and a URL template.
2. **From a file.** **Services → Import** restores the providers in a backup.
   This replaces your own providers after confirmation.
3. **From a link.** Paste the address of a JSON file into **Provider list URL**.
   Choose **Save** or use the refresh icon to save just the list immediately.
   To unsubscribe, clear the URL and choose **Save**.

Your own providers come first. Lurkle checks for updates hourly, even across
restarts. If a list can't be reached, Lurkle keeps the last working copy.

The [example provider file](docs/example-providers.json) includes JustWatch,
Letterboxd, IMDb, MyAnimeList, Goodreads and sample game servers. Replace the
`example.org` addresses with your own before using those entries.

> **Only add providers and lists from people you trust.** A provider decides
> where Watch online, Read or Play sends you, and a list can change at any time.

### Share a library across devices

Use the same **Provider list URL** on each device. The JSON object can also
include `games`, `links` (movies and series), and `favorites`. Copy these arrays
from an export, or host a selective export containing only those sections and
providers. Concerts can stay in `favorites` or go in a separate `concerts`
array in the provider file. For example, a list with just one concert could be

```json
{
  "format": "lurkle.providers",
  "version": 1,
  "concerts": [
    {
      "kind": "concert",
      "space": "music",
      "id": "local-summer-show",
      "name": "Summer show",
      "parts": [{ "name": "Opening set", "url": "https://example.org/set.mp4" }]
    }
  ]
}
```

Keep IDs stable across updates. Lists are read-only and limited to 1 MB.
Edit the hosted file to update all devices. Local entries take priority over
duplicates. Unsubscribing removes the shared entries and keeps your local data.
Export includes only local entries and, if selected, the subscription URL.
Never host a full backup. Anyone with the URL may be able to read the file.

### Links for one title

Some films are only on YouTube, or on one site that no provider covers. For
those, open the title and choose **Add a link for this title…** in the
**Watch online** menu. Paste the address and, if you like, a name. The link
opens in a new tab and appears only on that movie or series.

### Private backups

In **Settings → Services**, choose **Export**. All seven sections start checked.
Keep them all for a [full backup](docs/example-backup.json), or select just
**Playback providers** to share your templates. The provider list URL is a
separate choice. Save any edits before exporting.

**Game favorites and web links** includes custom artwork URLs. ROMs, firmware and saves
stay on the device. Reimport a matching ROM to play a restored favorite.

**Keep full backups private.** API keys and private URLs appear in plain text.

**Import** shows which sections it will replace before you confirm. Omitted
sections stay as they are. An empty section clears the saved value. For example,
`"favorites": []` clears your favorites and `"providerListUrl": null` removes
the subscription. Device preferences such as shuffle and repeat stay in the browser.

Import accepts version 2 backups only. Earlier backups and standalone provider
files cannot be imported.

### Placeholders

| Placeholder             | Value                                                   |
| ----------------------- | ------------------------------------------------------- |
| `{title}`               | Full title of the movie, series, book, song or game     |
| `{id}`                  | The catalog's own ID. For music, the YouTube video ID   |
| `{imdbId}`, `{tmdbId}`  | IMDb and TMDB IDs of movies and series                  |
| `{malId}`               | MyAnimeList ID of an anime                              |
| `{anilistId}`           | AniList ID of an anime                                  |
| `{season}`, `{episode}` | Selected season and episode                             |
| `{isbn}`, `{artist}`    | ISBN and author of a book. `{artist}` also for music    |
| `{kind:movie\|tv}`      | `movie` for movies, `tv` for series. Any two words work |

For the default Books catalog, `{id}` identifies an Open Library work. Use `{archiveId}`,
`{gutenbergId}` or `{standardEbooksId}` for direct links to those catalogs.

Separate alternatives with a pipe, for example `{isbn|title}`. Lurkle picks the
first nonempty value before opening the link. It cannot detect empty results
on the provider's page. ISBNs are checksum-checked, preferring the matching
edition and then ISBN-13 over ISBN-10. With a language filter, only IDs from
a matching edition are used for external catalogs.

Values are URL-encoded except for path separators in Standard Ebooks IDs. When a title has no value for a placeholder, for example
a series without an IMDb ID, Lurkle says so instead of opening a broken link.
Templates must use HTTPS and can't contain a user name or password.

Use **Anime** for a provider that handles both films and series, or
**Anime movies** and **Anime series** for different addresses. For anime films,
`{episode}` becomes `1` for sites that treat a movie as a single episode.

Music plays on YouTube unless you add a **Direct stream** provider for Music. The first one then plays
every song instead. Website providers for Music aren't used.

### File format

A backup containing only playback providers looks like this.

```json
{
  "format": "lurkle.backup",
  "version": 2,
  "providers": [
    {
      "space": "Series",
      "name": "Home server",
      "embed": true,
      "mode": "External link",
      "url": "https://media.example.org/shows/{tmdbId}/{season}/{episode}"
    }
  ]
}
```

| Field     | Value                                                                            |
| --------- | -------------------------------------------------------------------------------- |
| `space`   | `Movies`, `Series`, `Anime`, `Anime movies`, `Anime series`, `Books` or `Music`  |
| `name`    | Any label                                                                        |
| `mode`    | `External link` (default) or `Direct stream`                                     |
| `sandbox` | Optional boolean. Defaults to `true`. Only disable for trusted embedded players. |
| `embed`   | Optional boolean. Set to `true` for a movie, series or anime player page.        |
| `url`     | HTTPS URL template                                                               |

Backups can be up to 20 MB. If any section is invalid, nothing is imported.
Check templates for private tokens before sharing. See the
[provider guide](docs/providers.md) for more examples.

### Host a list

Export only **Playback providers** and keep the file under 1 MB.
A list can live at any HTTPS address that lets other sites read it (CORS).
Two options on GitHub work well.

- **A file in a repository.** Open it and select **Raw**. The address looks like
  `https://raw.githubusercontent.com/<user>/<repo>/main/providers.json`.
- **A gist.** Select **Raw**, then remove the long revision ID between `/raw/`
  and the file name, so the address follows your edits.
  `https://gist.githubusercontent.com/<user>/<gist-id>/raw/providers.json`.
  A secret gist is unlisted, not private: anyone with the link can read it.

GitHub caches raw files for a few minutes, so edits can take that long to
appear.

## Links from other sites

Replace the site's domain with your Lurkle domain and keep the rest of the
address. For example, `/title/tt12042730/` opens _Project Hail Mary_.

| Site            | Address                                           | Opens                                    |
| --------------- | ------------------------------------------------- | ---------------------------------------- |
| IMDb            | `/title/tt12042730`                               | The movie or series                      |
| TMDB            | `/movie/603`, `/tv/1399`                          | The title, with a TMDB key               |
| TVmaze          | `/shows/82`                                       | The series                               |
| MyAnimeList     | `/anime/5114`                                     | The anime film or series                 |
| Open Library    | `/works/OL45804W`, `/books/OL7353617M`, `/isbn/…` | The book                                 |
| Goodreads       | `/book/show/3`                                    | The book                                 |
| WorldCat        | `/title/731334386`                                | The book, if Open Library has its number |
| YouTube (Music) | `/watch?v=…`                                      | Music                                    |

Any other address opens the home page. AniList also uses `/anime/<id>`, but
with its own numbers, so its links open the wrong title or none.

## Keys

Keys are optional. Each one adds something to the catalogs. Follow the link next to
each service in Settings to get one.

| Service                                                     | Adds                                                                                    |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [TMDB](https://www.themoviedb.org/settings/api)             | Full movie and series catalog, cast and crew credits by role, more filters and services |
| [OMDb](https://www.omdbapi.com/apikey.aspx)                 | IMDb, Rotten Tomatoes and Metacritic scores                                             |
| [MDBList](https://mdblist.com/preferences/)                 | More scores                                                                             |
| [MyAnimeList](https://myanimelist.net/apiconfig)            | MyAnimeList scores and catalog                                                          |
| [Watchmode](https://api.watchmode.com/requestApiKey/)       | Where a title streams                                                                   |
| [Freesound](https://freesound.org/apiv2/apply)              | Ambient recording search                                                                |
| [OpenSubtitles](https://www.opensubtitles.com/en/consumers) | Subtitles tab                                                                           |

Without a TMDB key, Movies come from Cinemeta and Series from TVmaze.

**Streaming region** picks the country for streaming services and for the music
chart. **Music playlist** opens a YouTube Music playlist instead of the chart.

## Run your own

You need [Vite+](https://viteplus.dev) and Node. From the project directory, run

```sh
vp install
vp run dev
```

Then open [localhost:5173](http://localhost:5173) or try the
[IMDb shortcut](http://localhost:5173/title/tt0133093/). Use `localhost` for
music. YouTube can refuse to play songs on a bare IP address.

Lurkle is a SolidJS and TypeScript app served as static files. A small
Cloudflare Worker handles music, MyAnimeList, game metadata and the emulator page. You don't need to set up
a database or supply any API keys to deploy it.

To host your own copy on Cloudflare Workers, check the Worker name in
[cloudflare.config.ts](cloudflare.config.ts), then run

```sh
npx cf auth login
vp run deploy
```

| Command        | Purpose                                                            |
| -------------- | ------------------------------------------------------------------ |
| `vp check`     | Check formatting, lint and types                                   |
| `vp test`      | Run the unit tests                                                 |
| `vp run build` | Type-check and build the site and Worker into `.cloudflare/output` |
| `vp preview`   | Run the production build locally                                   |
| `vp run size`  | Measure download sizes after a build                               |
| `vp run types` | Regenerate Worker types after a configuration change               |

Opening Television fetches five datasets directly from iptv-org. The browser
caches the combined directory in IndexedDB for 24 hours. The next lookup
refreshes it, keeping the previous list available if the refresh fails.

The calendar icon opens the selected stream’s schedule in local time. It
appears only when an XMLTV guide has a matching channel and feed with
current or upcoming programs. Television loads compressed guides from
[Broadcast Atlas](https://broadcastatlas.com/) and [Kanya](https://epg.kanya.io/us/guide.xml.gz)
through the Worker. The browser processes them incrementally and keeps the
directory usable if either guide is unavailable.

[Architecture](docs/architecture.md) explains how the code is organized and
[the design notes](docs/decisions.md) explain why. See [performance](docs/performance.md)
for a comparison with the old app.

### Service cooldowns

For new integrations, use `request` or `getJson` in the browser (`serviceFetch` for raw responses) and `upstreamFetch` in the Worker. These helpers honor visible `Retry-After` delays and HTTP dates on errors. A 429 without a usable delay defaults to one minute. Requests during the wait fail locally without being queued or replayed.

Each page and Worker instance remembers its own cooldowns in memory. Apple audiobooks and podcasts share the same upstream limit. Lurkle’s minute limits apply per route, and a confirmed Cloudflare daily limit pauses all Worker API routes until midnight UTC.

## Privacy

- Settings, keys and favorites are stored unencrypted in your browser.
  **Clear all** in Settings removes them.
- Lurkle sets no cookies and has no analytics. YouTube's player loads only
  when you play music.
- When configured, IGDB credentials pass through `/api/game-details` to Twitch.
  The Worker temporarily caches the app token in memory and uses it for IGDB.
  Hasheous receives only hashes. Use a trusted deployment and protect any
  unencrypted backup that includes API keys.
- The MyAnimeList client ID
  passes through `/api/mal` because MyAnimeList blocks browsers. The Worker
  doesn't store it. OMDb, MDBList, Watchmode and older TMDB keys travel in
  request URLs, so they can appear in network logs.
- `/api/manga` sends title and chapter lookups to MangaDex. The browser loads
  individual pages directly from MangaDex delivery servers.
- `/api/gutenberg` requests the plain text of a public book by numeric ID.
  Scanned pages load directly from the Internet Archive. Reading positions
  stay in this browser and are excluded from backups.
- `/api/audiobooks` sends audiobook searches and listing IDs to Apple Books.
- `/api/podcasts` looks up charts, searches and show IDs in Apple Podcasts.
  Audio plays directly from episode hosts. Podcast and audiobook positions stay in this
  browser and are excluded from backups.
- `/api/music` receives only Music lookups, such as searches and the region.
  Public responses can be cached.

## Credits

Catalogs and data come from [TMDB](https://www.themoviedb.org),
[TVmaze](https://www.tvmaze.com), [AniList](https://anilist.co),
[MyAnimeList](https://myanimelist.net), [Open Library](https://openlibrary.org),
the [Internet Archive](https://archive.org),
[Radio Browser](https://www.radio-browser.info),
[iptv-org](https://github.com/iptv-org/iptv), Cinemeta,
[OMDb](https://www.omdbapi.com), [MDBList](https://mdblist.com),
[Watchmode](https://www.watchmode.com),
[OpenSubtitles](https://www.opensubtitles.com),
[Wikipedia](https://www.wikipedia.org) and YouTube Music. This product uses the
TMDB API but is not endorsed or certified by TMDB.

Icons come from [Lucide](https://lucide.dev). On Windows, flags come from
[Twemoji](https://github.com/twitter/twemoji) (CC BY 4.0), as packaged by
[country-flag-emoji-polyfill](https://github.com/talkjs/country-flag-emoji-polyfill)
(MIT).

HLS playback uses [hls.js](https://github.com/video-dev/hls.js). See the
[third-party licenses](public/licenses).
