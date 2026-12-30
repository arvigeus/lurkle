# Providers

A provider is an address template that says where a title can be watched, read or
played. Lurkle fills the template for the open title and lists the result under Watch,
Read or Play. The Read menu includes Open Library for every book.
Project Gutenberg and Standard Ebooks appear when Open Library supplies their IDs.
These built-in links stay out of provider exports. You can add more providers,
import a file, or follow a list someone else keeps.

## A provider

| Field       | Values                                                                                                            |
| ----------- | ----------------------------------------------------------------------------------------------------------------- |
| `space`     | `Movies`, `Series`, `Anime`, `Anime movies`, `Anime series`, `Books`, `Periodicals`, `Manga`, `Music`, `Games`    |
| `name`      | Any text, shown in the menu                                                                                       |
| `mode`      | `External link` (default), `Direct stream`, `Catalog` (subscribed periodicals), or a [game mode](#game-providers) |
| `platforms` | Games only. Optional list of system names from Settings.                                                          |
| `sandbox`   | Optional boolean. Defaults to `true`. Only disable for trusted embedded players.                                  |
| `embed`     | Optional boolean. Set to `true` for a movie, series or anime player page.                                         |
| `url`       | An HTTPS address template                                                                                         |

- **External link** opens the address in a new tab.
- **Embedded player** loads a movie, series or anime player page inside Lurkle.
  If the site blocks framing entirely, use **Open in a new tab**.
- **Direct stream** plays the address in Lurkle's player. Addresses ending in a media
  file, such as `.m3u8`, `.mp4` or `.mp3`, play in Lurkle whatever the mode says.
- A **Music** Direct stream provider plays every song through its address instead of
  YouTube.

For each compatible site, add `"embed": true` alongside its URL. You can omit
`mode` or keep `"mode": "External link"`. Omit `embed` or use `false` to open a
page in a new tab. In Settings, choose **Embedded player** for the same effect.
Direct streams, Books, Manga, Games and Music do not support `"embed": true`.

Embedded pages start sandboxed by default. If a trusted player rejects the sandbox,
uncheck **Sandbox player** in Settings or add `"sandbox": false` beside `"embed": true`.
This permits popups and navigation away from Lurkle. Subscribed lists can also set
this flag, so only subscribe to lists you trust. The shield button changes the current
session only. Reopening the player uses the provider setting. Same-origin frames
always remain sandboxed.

Lurkle requests a screen wake lock while a direct video plays or an embedded
player is visible. Cross-origin players can’t reliably report pauses or endings,
so close the player when finished. The browser may deny the request.

Use `Anime movies` and `Anime series` for different URL formats. Shared `Anime` entries
apply to both. For films, `{episode}` resolves to 1 for hosts that treat a film as a single episode.

## Game providers

Choose **Play ▾ → Add game provider** on a game page, or select **Games**
under **Settings → Playback providers**. Play prefers an installed ROM, then
the first provider whose template can be filled. Use the arrow to pick another.
No game providers are bundled. The menu also offers **Add ROM** for a missing
file. Web bookmarks open their saved URL directly.

![Game provider editor showing RomM and platform checkboxes](screenshots/provider.webp)

| Mode           | HTTPS address                                 | Where it plays |
| -------------- | --------------------------------------------- | -------------- |
| External link  | `https://games.example.org/play/{sha1}`       | New tab        |
| Direct ROM     | `https://files.example.org/{core}/{sha1}.zip` | Lurkle         |
| RomM           | `https://romm.example.org`                    | RomM’s player  |
| RomM in Lurkle | `https://romm.example.org`                    | Lurkle         |

Use **Platforms** in the Games provider editor to restrict a provider to
specific systems. Leave all unchecked for all systems. In JSON, omit
`platforms` for all systems or use a nonempty list of exact system names
from the editor, for example `"platforms": ["Game Boy", "Game Boy Color"]`.
Only matching providers appear in Play. Their order stays the same.

`{year}` uses the four-digit libretro release year, then the year from
Hasheous or IGDB, then a year in parentheses in the title such as `(1990)`.
Templates that require a missing year stay disabled until it becomes available.

For title-based links, `{cleanTitle}` strips trailing release tags and restores
leading articles. For example, `Adventure Island II (Asia) (En) (Pirate)`
becomes `Adventure Island II`, and `{slug}` produces `adventure-island-ii`.
`{igdbSlug}` uses the matched IGDB page name. Use `{igdbSlug|slug}` to fall
back to the local slug while metadata loads or when no match exists.
Title-based links can point to another platform or region. Fallbacks select
the first available value and do not retry broken URLs.

For exact releases, use `{sha1}` (also `{id}`), `{crc32}` or `{serial|sha1}`.
The NES SHA-1 excludes the iNES header. Imported ZIPs use the archive hash.
`{system}` is the full platform name, such as `Game Boy Advance`. `{core}` is
the EmulatorJS identifier, such as `gba`. `{title}` keeps the release tags.
`{region}` and `{language}` come from the catalog when available.

Here is a provider entry for a server that organizes games by title and year.

```json
{
  "space": "Games",
  "name": "Game pages",
  "mode": "External link",
  "platforms": ["DOS"],
  "url": "https://games.example.org/{slug}-{year}/"
}
```

For `Prince of Persia (1990)`, this opens
`https://games.example.org/prince-of-persia-1990/` when no other release year
is available. Replace the example host and path with your server's format.

Sign in to RomM in the same browser. On Play, Lurkle asks RomM for the
game by SHA-1, then tries its catalog CRC if there was no match. RomM must
allow the Lurkle origin through credentialed CORS and the browser must allow
the session cookie. Hosting both on the same site helps avoid cookie blocking.
Use the server base URL without credentials or query parameters.

Direct ROM servers must allow CORS and return a game file without relying on
cookies. Use a filename with the correct extension. Downloads for EmulatorJS
are temporary, limited to 1 GiB, and use your local firmware. Import a local
copy for offline play.

### If a game won’t open

| Symptom                       | What to check                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Provider missing              | Compare the selected platform with the system shown on the game. Game Boy and Game Boy Color are separate systems. |
| Disabled provider             | Read the reason under its name. A required year, serial or IGDB match may be unavailable.                          |
| Wrong edition or missing page | Slugs vary between sites. Try a hash-based provider or choose another source from Play.                            |
| RomM refuses the request      | Sign in on the server, then check cookie permissions and credentialed CORS for the exact Lurkle origin.            |
| Game opens to a blank screen  | Check the file format and firmware in Setup. For DOS or PSP, allow the player tab to open.                         |

## Searching for books

Books and Manga each list only configured external links that work with just the search text.
Choosing one immediately opens the search in a new tab. Use
`{title}` or `{isbn|title}` in the template. The latter uses the ISBN on a book
page when available and falls back to the typed words in search. A template that
requires an identifier or author is only available on individual books.

## Placeholders

For game-specific values such as `{year}`, `{slug}`, `{sha1}` and `{core}`, see
[Game providers](#game-providers).

| Placeholder          | Value                                   | Spaces                |
| -------------------- | --------------------------------------- | --------------------- |
| `{title}`            | The title's name, or the song's         | All                   |
| `{id}`               | The ID in the title's own catalog       | All                   |
| `{imdbId}`           | IMDb ID, such as `tt0133093`            | Movies, Series        |
| `{tmdbId}`           | TMDB ID                                 | Movies, Series        |
| `{malId}`            | MyAnimeList ID                          | Anime                 |
| `{anilistId}`        | AniList ID                              | Anime, Manga          |
| `{season}`           | Season number                           | Series, Anime         |
| `{episode}`          | Episode number                          | Series, Anime         |
| `{isbn}`             | ISBN                                    | Books                 |
| `{archiveId}`        | Internet Archive identifier             | Books                 |
| `{gutenbergId}`      | Project Gutenberg number                | Books                 |
| `{standardEbooksId}` | Standard Ebooks path                    | Books                 |
| `{artist}`           | The book's author, or the song's artist | Books, Manga, Music   |
| `{kind:a\|b}`        | `a` for movies, `b` for series          | Movies, Series, Anime |

Use `{isbn|title}` to try the ISBN first and then the title. Every alternative must
be a known placeholder. With a language filter, ISBN and Archive IDs come from
the first matching edition. When you open a book, Lurkle checks other editions in the same language for missing Project Gutenberg and Standard Ebooks IDs.

Values are URL-encoded except for validated Standard Ebooks paths such as
`jane-austen/pride-and-prejudice`. Each segment allows only ASCII letters, digits,
underscores and hyphens, and the path needs at least two segments.

A title without a value that the template needs shows the
provider greyed out, with the reason. For series, Watch online lists providers. The check mark
shows which provider will open when you select an episode. Each visit starts with the first
available provider.

Example: `https://www.themoviedb.org/{kind:movie|tv}/{tmdbId}` opens
`https://www.themoviedb.org/movie/603` for The Matrix.

## Rules

- The filled address must be HTTPS, without a user name or password.
- `{name}` that isn't a placeholder above makes the template invalid.
- Lurkle checks each template when it is added, imported or loaded.

## The file format

In Settings → Services → Export, select only Playback providers to make a file like this.

```json
{
  "format": "lurkle.backup",
  "version": 2,
  "providers": [
    {
      "space": "Movies",
      "name": "Letterboxd",
      "mode": "External link",
      "url": "https://letterboxd.com/imdb/{imdbId}/"
    }
  ]
}
```

[example-providers.json](example-providers.json) is a longer example. Settings → Services →
Import replaces the selected backup sections after confirmation. A providers-only backup
replaces your own templates and leaves the subscription and other settings alone.
The games section replaces game favorites and web links, including custom artwork URLs.
ROM files and saves stay on the device. Omitting games leaves the library unchanged.
See [example-backup.json](example-backup.json) for all seven sections. Imports require
`lurkle.backup` version 2 and reject the entire file if any section is invalid.

## Provider lists

Publish only the providers section. Never host a private backup. Hosted lists have a
1 MB limit and can also use a bare array of provider entries or the `lurkle.providers`
version 1 list format.

Settings → Provider list URL takes the HTTPS address of a provider file kept by someone
else. Save loads a new URL. The refresh icon fetches and saves just the list immediately.
Clear the address and save to unsubscribe. Lurkle checks for updates when you open it,
return to the tab or leave it open, once the last check is at least an hour old.
If a check fails, Lurkle keeps the last working copy. Your own providers come first; a list's provider that repeats one of
yours is dropped.

The list's server must allow other sites to read it (CORS). Files on GitHub's
`raw.githubusercontent.com` do.

A provider list is a set of addresses someone else chooses. Follow only lists from
people you trust.

### Subscribed periodicals

A provider list can include a `periodicals` array. Each series has a stable, unique
lowercase ID (letters, digits, hyphens and underscores, starting with a letter or
digit), display name, source, homepage and optional cover. List the issues in
reading order. Each needs a name, numeric publication year and original issue
URL. An optional direct PDF URL enables Read in browsers that support embedded
PDFs when the publisher allows framing. All URLs must use HTTPS.

```json
{
  "periodicals": [
    {
      "id": "retro",
      "name": "Retro",
      "source": "Example Press",
      "link": "https://example.org/retro/",
      "art": "https://example.org/retro/cover.jpg",
      "issues": [
        {
          "name": "March 1998",
          "year": 1998,
          "url": "https://example.org/retro/1",
          "pdf": "https://example.org/retro/1.pdf"
        }
      ]
    }
  ]
}
```

To add a magazine catalog to a subscription, put a named entry in the same
`providers` array as external links. Use one entry per publisher or collection.
A single catalog can list many magazines, each with a separate issue file.

```json
{
  "providers": [
    {
      "space": "Periodicals",
      "name": "Example Press",
      "mode": "Catalog",
      "url": "periodicals/index.json"
    },
    {
      "space": "Periodicals",
      "name": "Other Press",
      "mode": "Catalog",
      "url": "https://example.org/press/index.json"
    }
  ]
}
```

Catalog entries are resolved during subscription refresh. Their names group
magazines in the Catalog filter and replace the source labels from the index.
They do not appear as external links in the Read menu.

Each index contains an array of magazine objects without a wrapper. Relative
paths resolve from the file containing them. Lurkle merges the indexes in
order and fetches repeated URLs once. Give each magazine a unique ID across
providers, such as `press-retro`, so favorites stay associated with the right
title. A duplicate ID or failed index refresh preserves the previous cached
subscription. Legacy `periodicals` index strings and arrays of paths remain supported.

For larger lists, `issues` can instead point to a JSON array with the same issue
objects. Use an HTTPS URL or a relative JSON path such as
`"issues": "periodicals/retro.json"` in the feed, or `"issues": "retro.json"` in the adjacent index.
Optional `years` (for example `[1998, 1999]`) lets year filters match the series
without loading the file. Each issue may include its own HTTPS `art` cover.
Serve the JSON with CORS enabled for Lurkle. Only the selected magazine needs
its issue list.

Under Books → Periodicals, the default grid combines subscription titles with
Internet Archive. Filters → Catalog also offers Internet Archive alone, Open
Library’s broader Periodicals subject, Subscription alone, or a subscribed
catalog. Open a magazine’s Issues tab to browse its issues. Favorites reference the subscription by series ID.
