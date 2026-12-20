# Limitations

What doesn't work, what is weaker than it looks, and what was not checked.

## Known limitations

| Limitation                                                       | Effect                                                                                               | What would resolve it                                                |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Initial JavaScript is 46.3 KB, over the 40 KB budget             | About 6 KB more on every first visit                                                                 | See [performance.md](performance.md)                                 |
| A title page opened directly is 87.5 KB, over the 70 KB budget   | The grid behind it loads too                                                                         | Load the grid after the title, at the cost of an empty grid on close |
| HTTP-only streams can't play on the HTTPS site                   | Some radio and TV streams show "Open in a new tab" and an M3U download instead                       | None in the browser: mixed content is blocked                        |
| Streams without CORS headers can't play through hls.js           | In browsers without native HLS, such a stream fails and offers the same fallbacks                    | None in the browser                                                  |
| YouTube Music has no public API                                  | `/api/music` reads YouTube's own web API, and parses English labels; a YouTube change can break it   | An official API, if one appears                                      |
| TV channels are as fresh as the last deploy                      | New or removed iptv-org channels appear after the next build                                         | A scheduled rebuild                                                  |
| Keys in browser storage are readable by any script on the page   | An XSS flaw would expose them; the CSP narrows but does not remove the risk                          | Server-side storage, which the app deliberately avoids               |
| The CSP allows `connect-src https:`                              | Any HTTPS host can be fetched                                                                        | None: catalogs, provider lists and streams are arbitrary hosts       |
| API throttling runs inside the Worker                            | Rejected requests still consume Worker quota                                                         | Add a Cloudflare rate limiting rule on a custom domain               |
| Catalog answers are read field by field, not validated by schema | A changed answer shape shows missing fields instead of an error; `getJson` returns it typed by trust | Schemas per catalog, at the cost of size                             |
| Solid Router warns `RUN_WITH_ANCESTOR_OWNER` in development      | Console noise only; it comes from the router's lazy-route memos, not app code                        | A router release that creates them up front                          |

## Games

- A system can support imports without a libretro catalog. Archives and modified
  dumps may have no hash match. Metadata lookup failures leave Play available.
- A title slug can open a different edition. Platform filters narrow the list
  of providers but do not verify that a remote game exists.
- Large games can exceed browser memory or storage. Keep original ROMs, BIOS
  files and saves separately. Backups cover game favorites and web links.
- RomM requires credentialed CORS and a usable browser session. Direct ROM
  servers must permit cross-origin downloads. Live private servers and
  firmware-dependent gameplay are outside the automated tests.

## Not checked

| What                                                                        | What was checked instead                                                             |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Firefox and Safari                                                          | Headless Chrome only, through the DevTools protocol                                  |
| Real phones                                                                 | A 390 px wide emulated viewport                                                      |
| Screen readers                                                              | Roles, labels and keyboard paths in the DOM; no reader was run                       |
| A deployment to Cloudflare                                                  | `vp preview`, which runs the Worker and assets in `workerd` locally                  |
| Load time and rendering speed                                               | Only download sizes were measured                                                    |
| Keyed catalogs (TMDB, OMDb, MDBList, MyAnimeList, Watchmode, OpenSubtitles) | Unit tests of request building and parsing; no live calls, as no keys were available |

## Browser checks are not automated

The browser checks were scripts driving headless Chrome over the DevTools protocol,
outside the repository. They covered every space, title pages by direct address,
redirects from IMDb and Open Library addresses, Settings, favorites, filters, music,
radio and TV playback, the production build under its CSP, and an offline reload. They
are not part of `vp test`.
