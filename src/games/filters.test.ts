import { expect, it } from "vite-plus/test";
import { cleanFilters } from "../browse/fields";
import { gameFields, matchesGame } from "./filters";

const game = {
  id: "1",
  title: "Demo",
  system: "Game Boy",
  region: "USA / Europe",
  language: "English / French",
};
it("combines installation and individual catalog tags", () => {
  expect(
    matchesGame(game, { installation: "missing", region: "Europe", language: "English" }),
  ).toBe(true);
  expect(matchesGame(game, { region: "USA", language: "French" })).toBe(true);
  expect(matchesGame(game, { language: "Japanese" })).toBe(false);
  expect(matchesGame(game, { installation: "installed" })).toBe(false);
  expect(
    matchesGame(
      { ...game, file: { name: "Demo.gb", buffer: new ArrayBuffer(1) } },
      { installation: "installed" },
    ),
  ).toBe(true);
});
it("counts web games as installed without guessing missing metadata", () => {
  const web = { id: "2", title: "Demo", system: "Web", url: "https://example.org/" };
  expect(matchesGame(web, { installation: "installed" })).toBe(true);
  expect(matchesGame(web, { region: "USA" })).toBe(false);
});
it("keeps saved tags while catalogs load and ignores invalid installation values", () => {
  expect(
    cleanFilters(
      { installation: "recent", region: "Japan", language: "Japanese" },
      gameFields(() => []),
    ),
  ).toEqual({ region: "Japan", language: "Japanese" });
});
