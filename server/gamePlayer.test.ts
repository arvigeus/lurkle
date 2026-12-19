import { expect, it } from "vite-plus/test";
import { systems } from "../src/games/systems";
import { gamePlayer } from "./gamePlayer";

it("allows every EmulatorJS 4.2.3 system in the player", async () => {
  const cores =
    "atari5200 vb nds arcade nes gb coleco segaMS segaMD segaGG segaCD sega32x sega lynx mame ngp pce pcfx psx ws gba n64 3do psp atari7800 snes atari2600 jaguar segaSaturn amiga c64 c128 pet plus4 vic20 dos".split(
      " ",
    );
  expect(new Set(systems.map((s) => s.core))).toEqual(new Set(cores));
  const response = gamePlayer();
  expect(response.headers.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
  expect(response.headers.get("Cross-Origin-Embedder-Policy")).toBe("credentialless");
  const html = await response.text();
  for (const core of cores) expect(html).toContain(JSON.stringify(core));
});
