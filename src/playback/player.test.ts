import { createRoot, flush } from "solid-js";
import { describe, expect, it } from "vite-plus/test";
import type { Track } from "../media";
import type { Provider } from "../providers/provider";
import { createPlayer } from "./player";

const track = (n: number): Track => ({
  kind: "track",
  space: "music",
  videoId: String(n).padStart(11, "x"),
  name: "Song " + n,
  artist: "Artist",
});
const queue = Array.from({ length: 10 }, (_, i) => track(i));

function player(providers: Provider[] = []) {
  const p = createRoot(() => createPlayer(() => providers));
  flush();
  return p;
}
const playingName = (p: ReturnType<typeof player>) => {
  const now = p.now();
  return now?.kind === "track" ? now.track.name : now?.kind;
};

describe("player", () => {
  it("moves through the queue and knows its ends", () => {
    const p = player();
    p.playTrack(queue[0], () => queue);
    flush();
    expect(p.hasPrevious()).toBe(false);
    p.skip(1);
    flush();
    expect(playingName(p)).toBe("Song 1");
    expect(p.hasPrevious()).toBe(true);
    p.playTrack(queue[9], () => queue);
    flush();
    expect(p.hasNext()).toBe(false);
    p.trackEnded();
    flush();
    expect(playingName(p)).toBe("Song 9");
  });

  it("follows a queue that grows while playing", () => {
    const rows = queue.slice(0, 1);
    const p = player();
    p.playTrack(rows[0], () => rows);
    flush();
    expect(p.hasNext()).toBe(false);
    rows.push(queue[1]);
    p.trackEnded();
    flush();
    expect(playingName(p)).toBe("Song 1");
  });

  it("skips failed tracks only while playing by itself, and only a few in a row", () => {
    const p = player();
    p.playTrack(queue[0], () => queue);
    flush();
    // Chosen by the person: the failure is shown.
    expect(p.trackFailed()).toBe(false);
    p.trackEnded();
    flush();
    let skips = 0;
    while (p.trackFailed()) {
      flush();
      skips++;
    }
    expect(skips).toBe(5);
    expect(playingName(p)).toBe("Song 6");
  });

  it("starts counting again once something plays", () => {
    const p = player();
    p.playTrack(queue[0], () => queue);
    p.trackEnded();
    flush();
    for (let i = 0; i < 4; i++) {
      p.trackFailed();
      flush();
    }
    p.reportPlaying(true);
    p.trackEnded();
    flush();
    expect(p.trackFailed()).toBe(true);
  });

  it("plays through the person's own Music stream when there is one", () => {
    const p = player([
      { space: "music", name: "Mine", mode: "stream", url: "https://m.example/{artist}/{title}" },
    ]);
    p.playTrack(queue[2], () => queue);
    flush();
    const now = p.now();
    expect(now?.kind === "track" && now.url).toBe("https://m.example/Artist/Song%202");
  });

  it.each([undefined, true, false])(
    "applies the embedded provider sandbox option %s",
    (sandbox) => {
      const p = player();
      const url = "https://example.org/watch/123";
      p.openProvider("Test", { space: "series", mode: "embed", sandbox, name: "Site", url }, url);
      flush();
      expect(p.now()).toMatchObject({
        kind: "video",
        embedded: true,
        sandbox: sandbox !== false,
        url,
      });
    },
  );

  it("plays one thing at a time", () => {
    const p = player();
    p.playTrack(queue[0], () => queue);
    p.openProvider(
      "Trailer",
      { space: "movies", name: "Example", mode: "embed", url: "https://v.example/a.m3u8" },
      "https://v.example/a.m3u8",
    );
    flush();
    expect(p.now()).toMatchObject({ embedded: false });
    expect(playingName(p)).toBe("video");
    expect(p.currentKey()).toBeUndefined();
    p.stop();
    flush();
    expect(p.now()).toBeUndefined();
  });
});

it("shuffles without duplicates, retraces steps and repeats the queue", () => {
  const p = createRoot(() =>
    createPlayer(
      () => [],
      () => ({ shuffle: true, repeat: true }),
    ),
  );
  p.playTrack(queue[4], () => queue);
  flush();
  const names = new Set();
  for (let i = 0; i < queue.length; i++) {
    names.add(playingName(p));
    p.trackEnded();
    flush();
  }
  expect(names.size).toBe(queue.length);
  expect(playingName(p)).toBe("Song 4");
  p.skip(1);
  flush();
  p.skip(-1);
  flush();
  expect(playingName(p)).toBe("Song 4");
});
