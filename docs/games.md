# Games

![Games catalog filtered by system and region](screenshots/games.webp)

Choose a system or search by title. Games remembers your system and filters. Use
**Filters** to narrow the grid by installation status, region or language. A
check mark means you have a local copy or a saved web link. Catalog entries
contain metadata only.

Open a game and select **Play**. An installed ROM takes priority, followed by
the first matching provider with all required values. If neither is available,
**Play** opens the menu. Choose **Add ROM** to select a file or **Add game
provider** to connect a library. The arrow always opens the menu.

<table>
  <tr>
    <td><img src="screenshots/play.webp" alt="Play menu with a RomM library, Add ROM and Add game provider"></td>
    <td><img src="screenshots/setup.webp" alt="Setup tab showing NES file formats and the BIOS ZIP picker"></td>
  </tr>
</table>

## Local games

Use **+** to import local games up to 1 GiB each. The system picker lists the
formats for each EmulatorJS platform. Leave it on automatic for unique extensions
like `.nds`, `.z64` or `.gg`. Choose the system for shared formats like `.bin`,
`.iso`, `.d64` or `.zip`. Keep arcade sets zipped with their original filenames.
For multi-track discs, use a supported single-file image or a ZIP with the cue
sheet and tracks where supported. Large images need sufficient RAM and browser storage.

Lurkle skips duplicate checksums and matches files locally against available
libretro No-Intro catalogs. Other games appear under their filenames.

Open **Setup** on a game page to check supported formats, firmware requirements
and browser compatibility. Choose a BIOS ZIP there before playing if needed.
The browser saves one ZIP per system and reuses it for all its games. Include
regional files with distinct filenames together. Replace or clear the ZIP from
any game on that system. Firmware is excluded from backups and cleared with site data.
PSP and DOS open in a separate tab and require browser support for cross-origin
isolation and shared memory. PSP also requires WebGL 2.

## Web games

Add web games by name and HTTPS URL. On save, the app sends the URL without
its fragment to the Lurkle Worker to look up a preview image, icon and description.
The link still works if the site provides no metadata.

## Offline play

For offline play, start a ROM on each console while connected and let it finish
loading. The production app caches EmulatorJS in this browser. Clearing site data
or browser storage eviction can remove cached files and ROMs. Web games and the
full catalog need a connection.

## Game details

Opening a ROM page sends its SHA-1 and available catalog CRC32 to
`/api/game-details`. The Worker looks up the SHA-1 on [Hasheous](https://hasheous.org/)
and tries CRC32 if the SHA-1 is unknown. No ROM contents or filenames are
uploaded. Browsing the catalog, importing files and opening web games skip
this lookup. Recent results stay in memory until reload.

Libretro supplies the release details, logos and screenshots when available.
Hasheous can fill missing publisher and year fields, link to IGDB and supply a
labeled AI-generated description. The external-link icon beside Favorite opens
the matched IGDB page.

For IGDB summaries, genres, modes, franchises, company credits, ratings,
screenshots and videos, [register a Twitch application](https://api-docs.igdb.com/#getting-started)
and enter its client ID and client secret in **Settings → Services** under
**IGDB client ID** and **IGDB secret**. Save both fields to enable IGDB or
clear both to use Hasheous alone. No Worker secrets are required. Missing matches
or service outages leave local details and playback available. When IGDB supplies
videos, select the video button to open YouTube or use the arrow to choose a clip.

## Game providers

Open **Play ▾ → Add game provider** or choose **Games** in **Settings → Playback
providers**. Pick a mode and enter the HTTPS address. Under **Platforms**,
check the systems this provider supports or leave all unchecked for every
system. Choose **Add**, then **Save**.

- **External link** opens a game page in another tab.
- **Direct ROM** downloads a temporary copy and plays it with your local firmware.
- **RomM** opens your library’s player. **RomM in Lurkle** uses EmulatorJS here.

See the [game provider guide](providers.md#game-providers) for templates,
platform names, RomM setup and troubleshooting.
