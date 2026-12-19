export type System = {
  name: string;
  core: string;
  extensions: string[];
  catalog?: string;
};

function system(name: string, core: string, extensions: string, catalog?: string): System {
  return { name, core, extensions: extensions.split(" "), catalog };
}

// Catalog names are also the libretro thumbnail repository names.
function nintendo(name: string, core: string, extensions: string) {
  return system(name, core, extensions, "Nintendo - " + name);
}

export const systems = [
  nintendo("Game Boy", "gb", "gb"),
  nintendo("Game Boy Color", "gb", "gbc"),
  nintendo("Game Boy Advance", "gba", "gba"),
  nintendo("Nintendo Entertainment System", "nes", "nes"),
  nintendo("Super Nintendo Entertainment System", "snes", "sfc smc"),
  nintendo("Nintendo 64", "n64", "z64 v64 n64"),
  nintendo("Nintendo DS", "nds", "nds"),
  nintendo("Virtual Boy", "vb", "vb"),
  system("3DO", "3do", "iso chd zip"),
  system("Arcade (FinalBurn Neo)", "arcade", "zip"),
  system("Arcade (MAME)", "mame", "zip"),
  system("Atari 2600", "atari2600", "a26 bin", "Atari - 2600"),
  system("Atari 5200", "atari5200", "a52 bin", "Atari - 5200"),
  system("Atari 7800", "atari7800", "a78 bin", "Atari - 7800"),
  system("Atari Jaguar", "jaguar", "j64 jag abs rom", "Atari - Jaguar"),
  system("Atari Lynx", "lynx", "lnx lyx", "Atari - Lynx"),
  system("ColecoVision", "coleco", "col rom bin", "Coleco - ColecoVision"),
  system("Amiga", "amiga", "adf adz dms hdf lha ipf", "Commodore - Amiga"),
  system("Commodore 64", "c64", "d64 d81 t64 tap prg crt g64", "Commodore - 64"),
  system("Commodore 128", "c128", "d64 d71 d81 t64 tap prg crt"),
  system("Commodore PET", "pet", "d64 t64 tap prg"),
  system("Commodore Plus/4", "plus4", "d64 t64 tap prg crt", "Commodore - Plus-4"),
  system("Commodore VIC-20", "vic20", "d64 t64 tap prg crt 20 40 60 a0 b0", "Commodore - VIC-20"),
  system("DOS", "dos", "dosz zip exe com bat"),
  system("Neo Geo Pocket", "ngp", "ngp", "SNK - Neo Geo Pocket"),
  system("Neo Geo Pocket Color", "ngp", "ngc", "SNK - Neo Geo Pocket Color"),
  system("PC Engine / TurboGrafx-16", "pce", "pce chd zip", "NEC - PC Engine - TurboGrafx 16"),
  system("PC Engine SuperGrafx", "pce", "sgx", "NEC - PC Engine SuperGrafx"),
  system("PC-FX", "pcfx", "chd zip"),
  system("PlayStation", "psx", "pbp chd iso bin zip"),
  system("PlayStation Portable", "psp", "iso cso pbp elf", "Sony - PlayStation Portable"),
  system("Sega 32X", "sega32x", "32x bin", "Sega - 32X"),
  system("Sega CD", "segaCD", "chd iso zip"),
  system("Sega Game Gear", "segaGG", "gg", "Sega - Game Gear"),
  system("Sega Master System", "segaMS", "sms", "Sega - Master System - Mark III"),
  system("Sega Mega Drive / Genesis", "segaMD", "md gen smd bin", "Sega - Mega Drive - Genesis"),
  system("Sega Saturn", "segaSaturn", "chd iso zip"),
  system("Sega SG-1000", "sega", "sg", "Sega - SG-1000"),
  system("WonderSwan", "ws", "ws", "Bandai - WonderSwan"),
  system("WonderSwan Color", "ws", "wsc", "Bandai - WonderSwan Color"),
];

export function identifySystem(filename: string, selected?: string) {
  const matches = systems.filter(
    (s) =>
      (!selected || selected === s.name) &&
      s.extensions.some((ext) => filename.toLowerCase().endsWith("." + ext)),
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export const threadedCores = ["psp", "dos"];
