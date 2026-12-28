# Decisions

Each entry states what was chosen and why. The legacy app served as the specification,
not as code to translate.

## Stack

| Decision                              | Why                                                                                            |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| SolidJS 2 and Solid Router            | Fine-grained updates with no virtual DOM; async values with `Loading` and `Errored`            |
| No state or query library             | Signals in one context object and a 13-line fetch helper cover the app                         |
| Tailwind CSS 4 with design tokens     | One stylesheet of 9.0 KB gzip; tokens in `app.css` keep colours and spacing consistent         |
| Valibot                               | Validates storage, backups and provider files; small and tree-shaken                           |
| idb-keyval                            | IndexedDB in under 1 KB; one key per concern                                                   |
| Lucide, one import per icon           | Only the icons a route uses enter its chunk                                                    |
| hls.js light, loaded on demand        | Most browsers in use play HLS natively; hls.js is 115 KB                                       |
| Cloudflare Workers with static assets | Static assets serve the app. The Worker handles selected lookups and the isolated game player. |
| No SSR                                | The content is per person and from third parties; nothing to pre-render                        |

The `@vitejs/devtools` packages were removed. Vite+ DevTools stays off, because it
causes an HTML proxy error in this environment.

## Design

**The address holds the browse state.** Legacy kept filters in memory and IndexedDB.
In the address, Back, reload and sharing all work, and no migration of saved filters is
needed.

**The title page opens over the grid as a child route.** Closing it keeps the grid's
loaded pages and scroll position, without saving them anywhere.

**One feed per selection.** A new search or filter creates a new feed and disposes the
old one, which cancels its request. A late answer can't land in the wrong list.

**Client-side filtering is bounded.** Cinemeta and search results can't be filtered by
the service, so pages can come back empty. Four empty pages load by themselves; then the
list offers "Keep searching".

**Stored data is validated on every read.** There is no migration code: a value of
another shape falls back to its default.

**The browser stores service credentials.** No account and no
server-side storage. Browser storage is not protection against XSS, and the app does
not claim it is.

**ROM files stay in the browser.** Game identification uses file hashes.
Direct ROM and RomM requests go from the browser to the selected server.
Only the web game preview handler fetches a user-supplied address. It checks
the HTTPS destination on every redirect and returns selected metadata.

**The browser joins TV channels on demand.** Each browser downloads several MB
from iptv-org on first use and caches the result for 24 hours. This keeps the
directory independent of deployments and avoids Worker requests.

**The service worker is generated, not a library.** It needs a precache list and two
fetch strategies: under 50 lines of generated code.

## Legacy algorithms reused

Each was reused because it encodes knowledge of an outside service that the code can't
re-derive. The code was rewritten in TypeScript.

| Algorithm                                        | Why it was kept                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| TVmaze show index paged by ID range              | TVmaze has no popularity list; its index serves 250 IDs a page, with gaps, ending in a 404 |
| Radio station grouping by country, name and site | Radio Browser lists each bitrate as its own station                                        |
| Anime episodes via animap and Kitsu              | Only accepted when the mapping is unambiguous and confirms the MyAnimeList ID              |
| YouTube Music InnerTube parsing                  | The only way to the charts and search without an official API                              |
| Rating parsing of "7.9/10", "94%", "74/100"      | OMDb and MDBList report scores as display strings                                          |
| `lurkle.providers` v1 file format                | A published interchange format that people already share                                   |

## Dropped

| What                                        | Why                                       |
| ------------------------------------------- | ----------------------------------------- |
| GPUI canvas renderer, Rust and WebAssembly  | 3.4 MB, invisible to assistive technology |
| Migration of legacy storage and backups     | No backward compatibility, by requirement |
| Netlify and Vercel deployment               | Cloudflare only                           |
| Standalone `player.html`                    | Unreachable in legacy                     |
| Global request progress bar                 | Loading states sit where the wait happens |
| Old addresses (`#title/…`, Apple chart IDs) | Legacy-only                               |
