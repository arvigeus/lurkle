import { expect, it } from "vite-plus/test";
import * as v from "valibot";
import { AmbientPins } from "../schemas";
import { visibleLayers, DEFAULT_AMBIENT_PINS, toggleAmbientPin } from "./ambientSelection";

it("pins generated sounds and recordings without retaining playback levels", () => {
  const clip = {
    source: "freesound" as const,
    id: 823831,
    name: "Café",
    artist: "Example",
    license: "CC0",
    duration: 60,
    url: "https://cdn.freesound.org/previews/823/823831_123-hq.mp3",
    level: 40,
  };
  const pins = toggleAmbientPin(DEFAULT_AMBIENT_PINS, clip);
  expect(pins).toHaveLength(11);
  expect(pins.at(-1)).not.toHaveProperty("level");
  expect(v.is(AmbientPins, pins)).toBe(true);
  expect(toggleAmbientPin(pins, clip)).toEqual(DEFAULT_AMBIENT_PINS);
  expect(toggleAmbientPin(pins, 9)).not.toContain(9);
  expect(v.is(AmbientPins, [10])).toBe(false);
  expect(v.is(AmbientPins, [0, 0])).toBe(false);
});

it("keeps unpinned sounds searchable and active sounds visible only while playing", () => {
  expect(visibleLayers([], [], [])).toEqual([]);
  expect(visibleLayers([], [], [], (name) => name.includes("Thunder"))).toEqual([9]);
  const cafe = visibleLayers([], [], [], (name) => name.includes("Café"));
  expect(cafe).toMatchObject([{ id: 823831 }]);
  expect(visibleLayers([0, ...cafe], [30, 50, 0, 0, 0, 0, 0, 0, 0, 0, 40], [])).toEqual([
    0,
    ...cafe,
    1,
  ]);
});
