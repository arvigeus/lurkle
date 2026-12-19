# Providers

A provider is an address template that says where a title can be watched, read or
played. Lurkle fills the template for the open title and lists the result under Watch,
Read or Play. The Read menu includes Open Library for every book.
Project Gutenberg and Standard Ebooks appear when Open Library supplies their IDs.
These built-in links stay out of provider exports. You can add more providers,
import a file, or follow a list someone else keeps.

## A provider

| Field     | Values                                                                           |
| --------- | -------------------------------------------------------------------------------- |
| `space`   | `Movies`, `Series`, `Anime`, `Anime movies`, `Anime series`, `Books`, `Music`    |
| `name`    | Any text, shown in the menu                                                      |
| `mode`    | `External link` (default) or `Direct stream`                                     |
| `sandbox` | Optional boolean. Defaults to `true`. Only disable for trusted embedded players. |
| `embed`   | Optional boolean. Set to `true` for a movie, series or anime player page.        |
| `url`     | An HTTPS address template                                                        |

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
Direct streams, Books and Music do not support `"embed": true`.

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

## Searching for books

Books search lists only configured external links that work with just the search text.
Choosing one immediately opens the search in a new tab. Use
`{title}` or `{isbn|title}` in the template. The latter uses the ISBN on a book
page when available and falls back to the typed words in search. A template that
requires an identifier or author is only available on individual books.

## Placeholders

| Placeholder          | Value                                   | Spaces                |
| -------------------- | --------------------------------------- | --------------------- |
| `{title}`            | The title's name, or the song's         | All                   |
| `{id}`               | The ID in the title's own catalog       | All                   |
| `{imdbId}`           | IMDb ID, such as `tt0133093`            | Movies, Series        |
| `{tmdbId}`           | TMDB ID                                 | Movies, Series        |
| `{malId}`            | MyAnimeList ID                          | Anime                 |
| `{anilistId}`        | AniList ID                              | Anime                 |
| `{season}`           | Season number                           | Series, Anime         |
| `{episode}`          | Episode number                          | Series, Anime         |
| `{isbn}`             | ISBN                                    | Books                 |
| `{archiveId}`        | Internet Archive identifier             | Books                 |
| `{gutenbergId}`      | Project Gutenberg number                | Books                 |
| `{standardEbooksId}` | Standard Ebooks path                    | Books                 |
| `{artist}`           | The book's author, or the song's artist | Books, Music          |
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
