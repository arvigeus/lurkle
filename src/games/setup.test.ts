import { zipSync } from "fflate";
import { archiveNames } from "./firmware";
import { expect, it } from "vite-plus/test";
import { firmwareGuide, firmwareWarning, setupNote } from "./setup";
import { identifySystem } from "./systems";

it("distinguishes firmware requirements by system and media", () => {
  expect(firmwareGuide(identifySystem("a.lnx")!)).toContain("Required");
  expect(firmwareGuide(identifySystem("a.gbc")!)).toContain("gbc_bios.bin");
  expect(firmwareGuide(identifySystem("a.gb")!)).toContain("gb_bios.bin");
  const pce = identifySystem("a.pce")!;
  expect(firmwareGuide(pce, "cart.PCE")).not.toContain("syscard");
  expect(firmwareGuide(pce, "disc.chd")).toContain("syscard3.pce");
  expect(setupNote("psp")).toContain("WebGL 2");
});

it("only flags required firmware for known systems and media", () => {
  const game = { id: "test", system: "Atari Lynx", title: "Test" };
  const lynx = identifySystem("test.lnx")!;
  expect(firmwareWarning(lynx, game, {})).toContain("lynxboot.img");
  expect(firmwareWarning(lynx, game, { pending: true })).toBeUndefined();
  expect(firmwareWarning(lynx, game, { file: new File(["broken"], "bios.zip") })).toContain(
    "Could not verify",
  );
  expect(firmwareWarning(identifySystem("a.gba")!, game, {})).toBeUndefined();
  const pce = identifySystem("a.pce")!;
  expect(firmwareWarning(pce, { ...game, file: new File([], "cart.pce") }, {})).toBeUndefined();
  expect(firmwareWarning(pce, { ...game, file: new File([], "disc.chd") }, {})).toContain(
    "missing",
  );
});
it("checks the correct regional filename inside a ZIP and ignores empty files", () => {
  const sega = identifySystem("a.chd", "Sega CD")!;
  const game = {
    id: "test",
    system: sega.name,
    title: "Demo",
    file: new File([], "Demo (USA).chd"),
  };
  const zip = zipSync({
    "files/bios_CD_J.bin": new Uint8Array([1]),
    "bios_CD_U.bin": new Uint8Array(),
  });
  const names = archiveNames(new Uint8Array(zip).buffer);
  expect(names).toEqual(new Set(["bios_CD_J.bin"]));
  expect(firmwareWarning(sega, game, { names })).toContain("bios_CD_U.bin");
  expect(firmwareWarning(sega, { ...game, region: "Japan" }, { names })).toBeUndefined();
});
