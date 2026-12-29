import { expect, it } from "vite-plus/test";
import { createRoot, flush } from "solid-js";
import * as v from "valibot";
import { mediaLink } from "../lib/mediaLink";
import type { Concert } from "../media";
import { Favorite } from "../schemas";
import { createPlayer } from "../playback/player";
import { concertQueue, parseParts, setlist } from "./concert";

const video = "https://youtu.be/abcde123456";
const show: Concert = {
  kind: "concert",
  space: "music",
  id: "local-1",
  name: "Festival",
  parts: parseParts(
    "Opening | " +
      video +
      "\n\nhttps://example.org/set.mp4?x=1\nhttps://example.org/event\nhttps://example.org/encore.mp3",
  ),
};
it("normalizes known media hosts and leaves arbitrary pages external", () => {
  for (const url of [
    video,
    "https://music.youtube.com/watch?v=abcde123456",
    "https://youtube.com/live/abcde123456?si=x",
  ])
    expect(mediaLink(url)).toEqual({ kind: "youtube", videoId: "abcde123456" });
  expect(mediaLink("https://youtube.com/playlist?list=PL1234567890")?.kind).toBe("embed");
  expect(mediaLink("https://archive.org/details/show-1")).toEqual({
    kind: "embed",
    url: "https://archive.org/embed/show-1",
  });
  expect(mediaLink("https://vimeo.com/123")?.kind).toBe("embed");
  expect(mediaLink("https://youtube.com.example.org/watch?v=abcde123456")?.kind).toBe("external");
  expect(mediaLink("https://name@example.org/set.mp4")).toBeUndefined();
});
it("validates pasted and restored concerts", () => {
  expect(v.parse(Favorite, show)).toEqual(show);
  expect(() => parseParts(video + "\nhttps://youtube.com/watch?v=abcde123456")).toThrow(/Line 2/);
  expect(() => parseParts("javascript:alert(1)")).toThrow();
  for (const parts of [[], [{ name: "", url: "data:text/html,x" }]])
    expect(v.is(Favorite, { ...show, parts })).toBe(false);
});
it("plays consecutive parts in order even with song shuffle and repeat enabled", () => {
  const parts = setlist(show);
  const player = createRoot(() =>
    createPlayer(
      () => [],
      () => ({ shuffle: true, repeat: true }),
    ),
  );
  player.playTrack(parts[0].track!, () => concertQueue(parts, 0));
  flush();
  expect(player.now()).toMatchObject({ track: { name: "Opening", videoId: "abcde123456" } });
  player.trackEnded();
  flush();
  expect(player.now()).toMatchObject({
    url: "https://example.org/set.mp4?x=1",
    track: { video: true },
  });
  expect(player.hasNext()).toBe(false);
  expect(concertQueue(parts, 3)).toEqual([parts[3].track]);
});
