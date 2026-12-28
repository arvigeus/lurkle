# Performance

The first visit downloads 46.3 KB of JavaScript and 9.0 KB of CSS before the app can
render. That is 39% less JavaScript than the legacy app, in 13 requests instead of 43.

Two budgets are missed:

- **Initial JavaScript**: 46.3 KB against a 40 KB budget. The framework alone is about 35 KB.
- **A title page opened directly**: 87.5 KB against a 70 KB budget. Opened from the grid,
  it adds 18.0 KB to a page that is already loaded.

The spaces opened directly meet their 70 KB budget with little room: Movies and Series
are 0.5 KB under it, Radio and Television 0.7 KB.

All numbers are gzip sizes of the production build, measured on 2026-12-18.

## Budgets

| Measure                                   | Budget | Measured | Met |
| ----------------------------------------- | -----: | -------: | --- |
| Initial JavaScript                        |  40 KB |  46.3 KB | no  |
| Initial CSS                               |  15 KB |   9.0 KB | yes |
| Movies, opened directly (JS + CSS)        |  70 KB |  69.5 KB | yes |
| Series, opened directly                   |  70 KB |  69.5 KB | yes |
| Music, opened directly                    |  70 KB |  68.1 KB | yes |
| Radio or Television, opened directly      |  70 KB |  69.3 KB | yes |
| A movie page, opened directly             |  70 KB |  87.5 KB | no  |
| A book page, opened directly              |  70 KB |  84.0 KB | no  |
| Third-party player requests before a play |      0 |        0 | yes |

"Opened directly" counts the HTML's scripts and CSS, the route's chunks, and the
catalog the route loads first: Cinemeta for Movies, TVmaze for Series, Open Library for
books. The title page also loads the list behind it, because it opens over the grid.

## Compared with the legacy app

| Before the first render | Legacy  | Now     |
| ----------------------- | ------- | ------- |
| JavaScript              | 75.7 KB | 46.3 KB |
| CSS                     | 10.5 KB | 9.0 KB  |
| HTML                    | 2.4 KB  | 0.6 KB  |
| Requests                | 43      | 13      |

What the comparison holds and what it doesn't:

- Legacy ships its source unminified, without a bundler. Part of the difference is
  minification, not design.
- Legacy loads the code of every space up front. The new app loads each space when it
  opens, so a visit to Movies downloads 26 files in all.
- Both were measured the same way: the gzip size of everything the entry script imports
  statically, plus the stylesheets and the HTML.
- Load time and rendering speed were not measured. No claim is made about them.

## Where the initial JavaScript goes

Share of the minified bytes, from the source maps of an earlier build with 45.8 KB of
initial JavaScript. The restyle to the legacy look and the country pickers added 0.5 KB since; the table is not
measured again.

| Part             | Share |
| ---------------- | ----: |
| @solidjs/signals |   37% |
| @solidjs/router  |   21% |
| @solidjs/web     |   15% |
| Valibot          |    8% |
| Lucide icons     |    3% |
| solid-js         |    2% |
| App code         |   14% |

Solid's three packages are about 35 KB gzip of the 46.3 KB. Valibot is in the first load
because saved settings are validated before the first screen: they decide which catalogs
answer.

What would close the gap, and why it isn't done:

| Change                                          | Saves (est.) | Why not now                                                       |
| ----------------------------------------------- | -----------: | ----------------------------------------------------------------- |
| Replace @solidjs/router with a small router     |      ~6–7 KB | The app uses nested routes, search params and lazy routes from it |
| Validate storage without Valibot at startup     |        ~3 KB | A second validator, or code that duplicates the schemas           |
| Load the grid behind a direct title visit later |       ~10 KB | Closing the title would then show an empty grid while it loads    |

## What keeps routes small

- Each space is a lazy route.
- Each catalog's code loads when a selection needs it: Cinemeta, TVmaze, TMDB, OMDb,
  AniList, MyAnimeList and Open Library are separate chunks.
- A title page loads the film view or the book view, not both. Tabs past Overview load
  on first use.
- The view's code downloads while the title is looked up, not after.
- Images are files, never inlined into scripts.
- hls.js (115 KB) loads only for a stream the browser can't play itself.
- The YouTube player loads at the first song, never before.
- Five iptv-org datasets are joined and cached for 24 hours in the browser on first use of Television.

## How to measure

```bash
vp build
vp run size
```

`scripts/size.ts` prints the initial sizes and each route's total. Name other routes as
chunk names joined by `+`, and add `--files` to list each file:

```bash
vpx scripts/size.ts --files TitleSpace+tmdb+TitlePage+FilmView
```
