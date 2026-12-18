# Lurkle

Browse movies, series, books, music, radio and television in one place, and open each
title where you watch, read or listen to it. Lurkle has no account and no server-side
storage: settings, favorites, providers and API keys stay in your browser.

## Status

All six spaces work without any key:

| Space      | Catalog without a key        | With a key                              |
| ---------- | ---------------------------- | --------------------------------------- |
| Movies     | Cinemeta; anime from AniList | TMDB, OMDb, MDBList scores, MyAnimeList |
| Series     | TVmaze; anime from AniList   | TMDB, OMDb, MDBList scores, MyAnimeList |
| Books      | Open Library                 | —                                       |
| Music      | YouTube Music                | —                                       |
| Radio      | Radio Browser                | —                                       |
| Television | iptv-org                     | —                                       |

The features that need a key are built and unit-tested, but were not tried against the
live services. [docs/features.md](docs/features.md) lists each capability and its status.
[docs/limitations.md](docs/limitations.md) lists what doesn't work and what was not
checked.

Lurkle ships no streaming sources. People add providers, address templates such as
`https://example.org/watch/{imdbId}`, or follow a provider list. See
[docs/providers.md](docs/providers.md).

## Development

You need [Vite+](https://viteplus.dev) (`vp`) and Node.

```bash
vp install     # dependencies
vp dev         # app and Worker at http://localhost:5173
vp check       # format, lint and type checks
vp test        # unit tests
vp build       # production build into .cloudflare/output
vp preview     # the production build, with the Worker, in workerd
vp run size    # download sizes of the build; see docs/performance.md
```

`vp build` downloads the iptv-org datasets and joins them into `channels.json`. In
development the same happens when Television first asks for it, and the joined file is
cached for a day in `node_modules/.cache/lurkle`.

Vite+ DevTools is off (`devtools: false` in `vite.config.ts`): it causes an HTML proxy
error in this environment.

## Deployment

Lurkle runs on Cloudflare Workers with static assets, within the free tier.
`cloudflare.config.ts` names the Worker and sends only `/api/*` to it.

```bash
npx cf auth login    # once
vp run deploy        # builds, then uploads
```

`vp run types` regenerates the Worker's types in `.cloudflare/types` after a config
change. No secrets or manual provisioning are needed. The `API_LIMIT` binding allows
60 requests per minute per client IP for each of `/api/music` and `/api/mal`.
Counters are approximate and local to each Cloudflare location. Clients sharing
a public IP share its allowance. Rejected requests return HTTP 429 with a
60-second retry delay and still count as Worker invocations.

## Documentation

| Document                                     | What it covers                                    |
| -------------------------------------------- | ------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md) | Parts, domain types, data flow, Worker, security  |
| [docs/decisions.md](docs/decisions.md)       | What was chosen and why; reused legacy algorithms |
| [docs/features.md](docs/features.md)         | Feature inventory with status                     |
| [docs/limitations.md](docs/limitations.md)   | Known limitations and what was not checked        |
| [docs/performance.md](docs/performance.md)   | Measured sizes, budgets, legacy comparison        |
| [docs/providers.md](docs/providers.md)       | Provider templates, file format, provider lists   |

## Privacy

- API keys go only to the service that issued them, from your browser. The one
  exception is the MyAnimeList client ID, which passes through Lurkle's Worker because
  MyAnimeList blocks browsers. The Worker neither stores, caches nor logs it.
- Services backups include your playlist, provider list URL, favorites and title links. A backup without a subscription leaves your current one in place. Choose "Backup with API keys" to include keys. Providers have a separate export. Other preferences stay in this browser.
- Keys in browser storage can be read by any script on the page. Lurkle's content
  security policy narrows that, but it does not protect keys against a cross-site
  scripting flaw.
- No analytics. Third-party players load only when you press play.
