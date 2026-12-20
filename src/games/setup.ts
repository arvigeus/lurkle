import type { Game } from "./catalog";
import type { FirmwareState } from "./firmware";
import type { System } from "./systems";

// Defaults in EmulatorJS 4.2.3. These are guidelines, never launch gates.
// Firmware names follow the core documentation at https://docs.libretro.com/library/.
const firmware: Record<string, string> = {
  "3do": "Required. Include one supported 3DO BIOS, such as panafz1.bin or panafz10.bin.",
  lynx: "Required. Include the Lynx boot image lynxboot.img.",
  coleco: "Required. Include the ColecoVision BIOS colecovision.rom.",
  pcfx: "Required. Include the PC-FX BIOS pcfx.rom.",
  segaCD:
    "Required. Match the BIOS to the disc region. Use bios_CD_U.bin for North America, bios_CD_E.bin for Europe or bios_CD_J.bin for Japan. You can include all three in one ZIP.",
  psx: "Recommended. The built-in substitute can cause black screens or save problems. A compatible PlayStation BIOS such as scph5501.bin can help.",
  segaSaturn: "Optional. Try saturn_bios.bin if a game fails with the built-in substitute.",
  amiga:
    "Optional. If the built-in AROS firmware fails, try the matching Kickstart ROM, such as kick34005.A500 or kick40068.A1200.",
  atari5200: "Optional. The emulator includes a replacement BIOS. You can supply 5200.rom.",
  atari7800: "Optional. The original US BIOS uses the filename 7800 BIOS (U).rom.",
  gba: "Optional. The emulator can use gba_bios.bin.",
  nds: "Optional for standard DS games. Include bios7.bin, bios9.bin and firmware.bin together to use original firmware.",
  segaMD: "Optional. Use bios_MD.bin for the original startup ROM.",
  arcade:
    "Game dependent. Some arcade sets need a separate BIOS archive. Keep that archive intact inside the support ZIP.",
  mame: "Game dependent. Some arcade sets need additional BIOS or parent files. Use a complete set compatible with the selected MAME core.",
};

export function firmwareGuide(system: System, filename?: string) {
  if (system.core === "gb")
    return system.name === "Game Boy Color"
      ? "Optional. Use gbc_bios.bin for the original startup screen."
      : "Optional. Use gb_bios.bin for the original startup screen.";
  if (
    system.core === "pce" &&
    system.extensions.includes("chd") &&
    !filename?.toLowerCase().endsWith(".pce")
  )
    return "CD games require a system card, usually syscard3.pce. Cartridge games run without it.";
  return (
    firmware[system.core] ??
    "Standard games usually run without a separate BIOS. Try the game first."
  );
}

export function setupNote(core: string) {
  switch (core) {
    case "arcade":
    case "mame":
      return "Keep the game ZIP’s original filename. Use a self-contained set that includes any required parent ROMs.";
    case "psp":
      return "Play opens a new tab. Your browser needs shared memory, cross-origin isolation and WebGL 2.";
    case "dos":
      return "Play opens a new tab. Your browser needs shared memory and cross-origin isolation. Keep the game’s files together in one archive.";
    case "psx":
    case "pcfx":
    case "segaCD":
    case "segaSaturn":
    case "3do":
    case "pce":
      return "For multi-track discs, keep the cue sheet and all referenced tracks together in a single game ZIP.";
  }
}

// Alternatives for the default cores. Arcade dependencies vary by ROM set.
function requiredFiles(system: System, game: Game) {
  switch (system.core) {
    case "lynx":
      return ["lynxboot.img"];
    case "coleco":
      return ["colecovision.rom", "coleco.rom", "os7.u2"];
    case "pcfx":
      return ["pcfx.rom"];
    case "3do":
      return [
        "panafz1.bin",
        "panafz10.bin",
        "panafz10-norsa.bin",
        "panafz10e-anvil.bin",
        "panafz10e-anvil-norsa.bin",
        "panafz1j.bin",
        "panafz1j-norsa.bin",
        "goldstar.bin",
        "sanyotry.bin",
        "3do_arcade_saot.bin",
      ];
    case "pce":
      if (system.extensions.includes("chd") && /\.chd$/i.test(game.file?.name ?? ""))
        return ["syscard3.pce", "syscard2.pce", "syscard1.pce", "gexpress.pce"];
      break;
    case "segaCD": {
      const region = game.region || game.file?.name?.match(/\((USA|Europe|Japan)\)/i)?.[1];
      switch (region?.toLowerCase()) {
        case "usa":
          return ["bios_CD_U.bin"];
        case "europe":
          return ["bios_CD_E.bin"];
        case "japan":
          return ["bios_CD_J.bin"];
        default:
          return ["bios_CD_U.bin", "bios_CD_E.bin", "bios_CD_J.bin"];
      }
    }
  }
}

export function firmwareWarning(system: System, game: Game, state: FirmwareState) {
  if (state.pending) return;
  const files = requiredFiles(system, game);
  if (!files) return;
  if ((state.file && !state.names) || (state.error && !state.file))
    return "Could not verify the required BIOS. Check your firmware ZIP.";
  if (files.some((name) => state.names?.has(name))) return;
  return files.length === 1
    ? "Required BIOS missing: " + files[0]
    : "Required BIOS missing. Choose a ZIP containing a compatible firmware file.";
}
