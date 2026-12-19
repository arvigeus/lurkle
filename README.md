<p align="center">
  <img src="docs/screenshots/movies.webp" alt="Lurkle showing a grid of movie posters" width="100%">
</p>

# Lurkle

**One place to browse movies, series, anime, music, books, radio and TV, then
open them wherever you watch.**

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

- **Six spaces, one interface.** Movies and Series (both with anime catalogs), Music,
  Books, Radio and Television. Each has search, filters and favorites, on a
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
  handles YouTube Music lookups and MyAnimeList requests.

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

## Games

Use **+** to import local games up to 1 GiB each. The system picker lists the
formats for each EmulatorJS platform. Leave it on automatic for unique extensions
like `.nds`, `.z64` or `.gg`. Choose the system for shared formats like `.bin`,
`.iso`, `.d64` or `.zip`. Keep arcade sets zipped with their original filenames.
For multi-track discs, use a supported single-file image or a ZIP with the cue
sheet and tracks where supported. Large images need sufficient RAM and browser storage.

Lurkle skips duplicate checksums and matches files locally against available
libretro No-Intro catalogs. Other games appear under their filenames.
If a core needs firmware, select your BIOS ZIP on the game page before playing.
PSP and DOS open in a separate tab and require browser support for cross-origin
isolation and shared memory. PSP also requires WebGL 2.
Add web games by name and HTTPS URL. On save, the app sends the URL without
its fragment to the Lurkle Worker to look up a preview image, icon and description.
The link still works if the site provides no metadata. Game pages show libretro
logos where available.

The Games tab remembers the selected system and library filter.

For offline play, start a ROM on each console while connected and let it finish loading.
The production app caches EmulatorJS in this browser. Clearing site data or browser
storage eviction can remove cached files and ROMs. Web games and the full catalog
need a connection.

## Providers

To watch a movie, Lurkle needs to know _where_. A **provider** is a URL
template with placeholders that Lurkle fills in for the title you selected.

```text
https://www.imdb.com/title/{imdbId}/   →   https://www.imdb.com/title/tt1160419/
```

Playback providers appear under **Watch online** in the order you added
them. On a movie page, the button opens the first available provider. Use the
arrow beside it to choose another.

For a series, **Watch online** always opens the list. A check mark shows the
current provider. Choose one, then pick an episode to start watching.
The next time you open the series, the first available provider is selected again.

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

### Books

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
Letterboxd, IMDb, MyAnimeList, Goodreads and others. Replace the
`example.org` addresses with your own before using those entries.

> **Only add providers and lists from people you trust.** A provider decides
> where Watch online sends you, and a list can change at any time.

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

**Game favorites and web links** includes custom artwork URLs. ROMs and saves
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
| `{title}`               | Title of the movie, series, book or song                |
| `{id}`                  | The catalog's own ID. For music, the YouTube video ID   |
| `{imdbId}`, `{tmdbId}`  | IMDb and TMDB IDs of movies and series                  |
| `{malId}`               | MyAnimeList ID of an anime                              |
| `{anilistId}`           | AniList ID of an anime                                  |
| `{season}`, `{episode}` | Selected season and episode                             |
| `{isbn}`, `{artist}`    | ISBN and author of a book. `{artist}` also for music    |
| `{kind:movie\|tv}`      | `movie` for movies, `tv` for series. Any two words work |

For Books, `{id}` identifies an Open Library work. Use `{archiveId}`,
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
Cloudflare Worker handles `/api/music` and `/api/mal`. You don't need to set up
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

The build downloads the iptv-org datasets and joins them into `channels.json`.
In development this happens when you first open Television. The result is
cached for a day.

[Architecture](docs/architecture.md) explains how the code is organized and
[the design notes](docs/decisions.md) explain why. See [performance](docs/performance.md)
for a comparison with the old app.

## Privacy

- Settings, keys and favorites are stored unencrypted in your browser.
  **Clear all** in Settings removes them.
- Lurkle sets no cookies and has no analytics. YouTube's player loads only
  when you play music.
- Keys go straight to the service they belong to. The MyAnimeList client ID
  passes through `/api/mal` because MyAnimeList blocks browsers. The Worker
  doesn't store it. OMDb, MDBList, Watchmode and older TMDB keys travel in
  request URLs, so they can appear in network logs.
- `/api/music` receives only Music lookups, such as searches and the region.
  Public responses can be cached.

## Limitations

- **YouTube Music has no public API.** Lurkle uses the one its website uses,
  without an account. It can change at any time. Everything that depends on it
  is in `server/youtube-music.ts`.
- **Radio and TV streams** come from public lists. Some channels are offline
  or only work in their own country. Others use HTTP or block requests from
  other sites. The media player button in the playback bar downloads a
  playlist for VLC or mpv.
- **New TV channels** appear when you rebuild the site.
- **Hiding the music video** goes beyond YouTube's embed rules, which ask for a
  visible player. The video shows by default, and hiding it is up to you.

See the [feature list](docs/features.md) and [testing notes](docs/limitations.md)
for what works and what still needs checking, including Safari and live
services that require a key.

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
