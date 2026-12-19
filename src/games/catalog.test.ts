import { expect, it, vi } from "vite-plus/test";
import {
  parseField,
  gameHoverText,
  loadDetails,
  thumbnail,
  parseCatalog,
  fingerprint,
  identifySystem,
  systems,
} from "./catalog";
it("matches file bytes to a DAT entry independent of filename", async () => {
  const id = await fingerprint(new Blob(["abc"]));
  const games = parseCatalog(
    `clrmamepro (
 name "Catalog"
)
game (
 name "A & B (World)"
 rom ( name "Example.gb" size 3 sha1 A9993E364706816ABA3E25717850C26C9CD0D89D )
)
game (
 name "Incomplete"
)`,
    systems[0],
  );
  expect(games.size).toBe(1);
  expect(games.get(id)).toMatchObject({
    title: "A & B (World)",
    system: "Game Boy",
    art: expect.stringContaining("A%20_%20B"),
  });
});
it("selects cores only for supported extensions", () => {
  expect(identifySystem("Demo.GBC")?.core).toBe("gb");
  expect(identifySystem("demo.smc")?.core).toBe("snes");
  expect(identifySystem("demo.gba.zip")).toBeUndefined();
});

it("builds a direct cover URL for a regional release", () => {
  expect(thumbnail("Game Boy Advance", "007 - Everything or Nothing (Japan)", "Boxarts")).toBe(
    "https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Game_Boy_Advance/master/Named_Boxarts/007%20-%20Everything%20or%20Nothing%20(Japan).png",
  );
});
it("joins supplemental metadata by CRC and supports numeric player counts", () => {
  const text =
    'game (\n comment "Different title"\n genre "Shooter"\n users 2\n rom ( crc caf2e99f )\n)\ngame (\n rom ( crc FFFFFFFF )\n)';
  expect(parseField(text, "genre")).toEqual(new Map([["CAF2E99F", "Shooter"]]));
  expect(parseField(text, "maxusers").get("CAF2E99F")).toBe("2");
});

it("lists one NES release and recognizes its payload while keeping the metadata CRC", async () => {
  const nes = identifySystem("Demo.NES")!;
  expect(nes.core).toBe("nes");
  const data = new Blob([new Uint8Array([78, 69, 83, 26, ...Array(12).fill(0)]), "abc"]);
  const catalog = parseCatalog(
    `game (
 name "Demo (USA)"
 rom ( name "Demo (USA).nes" crc 1234ABCD sha1 0000000000000000000000000000000000000000 )
)
game (
 name "Demo (USA)"
 rom ( name "Demo (USA).unh" crc 76543210 sha1 A9993E364706816ABA3E25717850C26C9CD0D89D )
)`,
    nes,
  );
  expect(catalog.size).toBe(1);
  expect(catalog.get(await fingerprint(data, nes))).toMatchObject({
    title: "Demo (USA)",
    crc: "1234ABCD",
  });
});

it("shows catalog and cached console details without fetching on hover", async () => {
  const game = {
    title: "Demo",
    system: systems[0].name,
    id: "test",
    region: "Japan",
    crc: "ABCDEF12",
  };
  const request = vi.fn(
    async () => new Response('game (\n genre "Puzzle"\n rom ( crc ABCDEF12 )\n)'),
  );
  vi.stubGlobal("fetch", request);
  try {
    expect(gameHoverText(game)).toBe("Demo\nGame Boy\nJapan");
    expect(request).not.toHaveBeenCalled();
    await loadDetails(systems[0], "00000000");
    request.mockClear();
    expect(gameHoverText(game)).toContain("Game Boy · Puzzle");
    expect(request).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("routes all registered formats and requires a selection for shared ones", () => {
  expect(new Set(systems.map((s) => s.name)).size).toBe(systems.length);
  for (const system of systems) {
    for (const extension of system.extensions) {
      expect(identifySystem("Game." + extension.toUpperCase(), system.name)).toBe(system);
    }
  }
  expect(identifySystem("Game.iso")).toBeUndefined();
  expect(identifySystem("Game.zip", "Game Boy")).toBeUndefined();
  expect(identifySystem("Game.zip", "Arcade (MAME)")?.core).toBe("mame");
  expect(identifySystem("Game.Z64")?.core).toBe("n64");
  expect(identifySystem("Game.gg")?.core).toBe("segaGG");
});

it("uses the platform's libretro repository for artwork", () => {
  expect(thumbnail("Sega Mega Drive / Genesis", "Example", "Titles")).toContain(
    "/Sega_-_Mega_Drive_-_Genesis/master/Named_Titles/",
  );
});
