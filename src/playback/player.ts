// What plays, and what plays next. One thing plays at a time, and it keeps
// playing while the person browses other spaces. The player bar, loaded on first
// use, turns this state into media elements and the YouTube player.
import { createMemo, createSignal } from "solid-js";
import { itemKey, type Broadcast, type Stream, type Track } from "../media";
import { playsInLurkle, resolveTemplate, type Provider } from "../providers/provider";

/** Unavailable tracks skipped in a row before a queue stops by itself. */
const MAX_SKIPS = 5;

export type NowPlaying =
  | {
      kind: "track";
      track: Track;
      /** Rows of the list the track came from. Rows loaded later extend it. */
      queue: () => readonly Track[];
      /** A Music direct stream provider's address; YouTube plays the track otherwise. */
      url?: string;
      /** The previous track ended or failed, rather than the person choosing this one. */
      automatic: boolean;
    }
  | { kind: "broadcast"; item: Broadcast; stream: Stream }
  | { kind: "video"; name: string; url: string; hls: boolean };

export type Player = ReturnType<typeof createPlayer>;

export function createPlayer(providers: () => readonly Provider[]) {
  const [now, setNow] = createSignal<NowPlaying>();
  /** Whether media is audibly playing, as the bar reports it. */
  const [playing, setPlaying] = createSignal(false);
  let skipped = 0;

  const queuePosition = createMemo(() => {
    const current = now();
    if (current?.kind !== "track") return;
    const key = itemKey(current.track);
    const queue = current.queue();
    return { queue, index: queue.findIndex((track) => itemKey(track) === key) };
  });
  const neighbour = (step: number) => {
    const position = queuePosition();
    return position && position.index >= 0 ? position.queue[position.index + step] : undefined;
  };

  function playTrack(track: Track, queue: () => readonly Track[], automatic = false) {
    if (!automatic) skipped = 0;
    // The person's own Music stream plays every song in place of YouTube.
    const own = providers().find((p) => p.space === "music" && playsInLurkle(p.mode, p.url));
    const url = own
      ? resolveTemplate(own.url, {
          title: track.name,
          id: track.videoId,
          artist: track.artist,
          series: false,
        })
      : undefined;
    setPlaying(false);
    setNow({ kind: "track", track, queue, url, automatic });
  }

  return {
    now,
    playing,
    /** Key of the playing track or broadcast, for highlighting its row. */
    currentKey: createMemo(() => {
      const current = now();
      if (current?.kind === "track") return itemKey(current.track);
      if (current?.kind === "broadcast") return itemKey(current.item);
    }),
    hasPrevious: () => !!neighbour(-1),
    hasNext: () => !!neighbour(1),

    /** Throws a ServiceError when the Music provider can't build an address. */
    playTrack: (track: Track, queue: () => readonly Track[]) => playTrack(track, queue),
    playBroadcast(item: Broadcast, stream: Stream) {
      setPlaying(false);
      setNow({ kind: "broadcast", item, stream });
    },
    playVideo(name: string, url: string, hls: boolean) {
      setPlaying(false);
      setNow({ kind: "video", name, url, hls });
    },
    skip(step: 1 | -1) {
      const target = neighbour(step);
      const current = now();
      if (target && current?.kind === "track") playTrack(target, current.queue);
    },
    stop() {
      setPlaying(false);
      setNow(undefined);
    },

    // Reports from the bar.
    reportPlaying(value: boolean) {
      if (value) skipped = 0;
      setPlaying(value);
    },
    /** The track finished: play the next one, if any. */
    trackEnded() {
      setPlaying(false);
      const target = neighbour(1);
      const current = now();
      if (target && current?.kind === "track") playTrack(target, current.queue, true);
    },
    /**
     * A track couldn't play. A queue playing by itself moves on, up to a limit;
     * returns false when the failure should be shown instead.
     */
    trackFailed(): boolean {
      setPlaying(false);
      const current = now();
      const target = neighbour(1);
      if (current?.kind !== "track" || !current.automatic || !target || ++skipped > MAX_SKIPS)
        return false;
      playTrack(target, current.queue, true);
      return true;
    },
  };
}
