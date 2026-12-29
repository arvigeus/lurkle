import { createRoot, flush } from "solid-js";
import { it, expect, vi } from "vite-plus/test";
import * as v from "valibot";
import { Favorite } from "../schemas";
import { itemKey, type Episode, type Mix } from "../media";
import { synthesizedCount } from "./layers";
import { layers, soundSamples } from "./ambient";
import { createPlayer } from "./player";

const episodes: Episode[] = ["1", "2"].map((id) => ({
  kind: "episode",
  space: "music",
  id,
  name: id,
  url: "https://example.org/" + id,
}));
const mix: Mix = { kind: "mix", space: "radio", name: "Rain", levels: [50, 0, 0, 0, 0, 0] };
it("keeps the episode queue independent of Music providers, shuffle and repeat", () => {
  const player = createRoot(() =>
    createPlayer(
      () => [{ space: "music", mode: "stream", name: "Test", url: "https://example.org/{id}.mp3" }],
      () => ({ repeat: true, shuffle: true }),
    ),
  );
  let rows = episodes;
  player.playTrack(rows[0], () => rows);
  rows = [];
  flush();
  expect(player.now()).toMatchObject({ url: episodes[0].url });
  player.trackEnded();
  flush();
  expect(player.now()).toMatchObject({ url: episodes[1].url });
  expect(player.hasNext()).toBe(false);
});
it("keeps one engine across layer edits and closes it on source changes", async () => {
  const engine = {
    update: vi.fn(),
    pause: vi.fn(async () => {}),
    play: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
  };
  const player = createRoot(() => createPlayer(() => []));
  await player.playMix(mix, engine);
  flush();
  await player.toggleMix();
  flush();
  expect(engine.pause).toHaveBeenCalledOnce();
  await player.playMix({ ...mix, levels: [30, 20, 0, 0, 0, 0] }, engine);
  flush();
  expect(engine.play).toHaveBeenCalledOnce();
  expect(engine.close).not.toHaveBeenCalled();
  player.playTrack(episodes[0], () => episodes);
  flush();
  expect(engine.close).toHaveBeenCalledOnce();
});
it("validates saved layer levels and gives different balances distinct keys", () => {
  expect(v.is(Favorite, mix)).toBe(true);
  expect(v.parse(Favorite, mix)).toMatchObject({
    levels: layers.map((_, i) => (i === 0 ? 50 : 0)),
  });
  expect(v.is(Favorite, { ...mix, levels: layers.map(() => 30) })).toBe(true);
  for (const levels of [[1], layers.map(() => 0), layers.map(() => 101)])
    expect(v.is(Favorite, { ...mix, levels })).toBe(false);
  expect(itemKey(mix)).not.toBe(itemKey({ ...mix, levels: [30, 0, 0, 0, 0, 0] }));
});
it("generates finite, audible samples for every layer", () => {
  layers.slice(0, synthesizedCount).forEach((_, index) => {
    const samples = new Float32Array(24000);
    soundSamples(index, 24000, samples);
    expect(samples.every(Number.isFinite)).toBe(true);
    expect(samples.some((x) => Math.abs(x) > 0.02)).toBe(true);
  });
});

it("restores online-only mixes and validates the recording source and balance", () => {
  const clip = {
    source: "commons" as const,
    id: 24020170,
    name: "Rain and thunder",
    artist: "ezwa",
    license: "Public domain",
    duration: 60,
    url: "https://upload.wikimedia.org/wikipedia/commons/b/bb/Rain_and_thunder_%281%29.ogg",
    level: 28,
  };
  const sound = {
    ...clip,
    source: "freesound" as const,
    id: 1234,
    license: "CC0",
    url: "https://cdn.freesound.org/previews/1/1234_456-hq.mp3",
  };
  const saved = { ...mix, levels: layers.map(() => 0), online: [clip, sound] };
  expect(v.parse(Favorite, saved)).toEqual(saved);
  expect(itemKey(saved)).toBe(itemKey({ ...saved, online: [sound, clip] }));
  expect(itemKey(saved)).not.toBe(itemKey({ ...saved, online: [clip, { ...sound, level: 80 }] }));
  for (const online of [
    [clip, clip],
    [{ ...clip, level: 0 }],
    [{ ...sound, url: clip.url }],
    [{ ...clip, url: clip.url + "?token=key" }],
    [{ ...clip, url: "https://example.org/audio.ogg" }],
  ])
    expect(v.is(Favorite, { ...saved, online })).toBe(false);
});
