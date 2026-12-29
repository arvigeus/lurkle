import type { AmbientEngine } from "./ambient";
// What plays, and what plays next. One thing plays at a time, and it keeps
// playing while the person browses other spaces. The player bar, loaded on first
// use, turns this state into media elements and the YouTube player.
import { createMemo, createSignal } from "solid-js";
import { openExternal } from "../lib/url";
import { itemKey, type Broadcast, type Stream, type Playable, type Mix } from "../media";
import { isDirectStream, resolveTemplate, type Provider } from "../providers/provider";

/** Unavailable tracks skipped in a row before a queue stops by itself. */
const MAX_SKIPS = 5;

export type NowPlaying =
  | {
      kind: "track";
      track: Playable;
      /** Rows of the list the track came from. Rows loaded later extend it. */
      queue: () => readonly Playable[];
      /** A Music direct stream provider's address; YouTube plays the track otherwise. */
      url?: string;
      /** The previous track ended or failed, rather than the person choosing this one. */
      automatic: boolean;
    }
  | { kind: "ambient"; mix: Mix; engine: AmbientEngine }
  | { kind: "broadcast"; item: Broadcast; stream: Stream }
  | { kind: "video"; name: string; url: string; embedded: boolean; sandbox: boolean };

export type Player = ReturnType<typeof createPlayer>;

export function createPlayer(
  providers: () => readonly Provider[],
  modes: () => { shuffle: boolean; repeat: boolean } = () => ({ shuffle: false, repeat: false }),
) {
  const [now, change] = createSignal<NowPlaying>();
  let engine: AmbientEngine | undefined;
  function setNow(next?: NowPlaying) {
    const incoming = next?.kind === "ambient" ? next.engine : undefined;
    if (engine && engine !== incoming) void engine.close();
    engine = incoming;
    change(next);
  }
  /** Whether media is audibly playing, as the bar reports it. */
  const [playing, setPlaying] = createSignal(false);
  let skipped = 0;

  // Keep the shuffled order stable for Previous and append newly loaded songs.
  let order: string[] = [];
  const queuePosition = createMemo(() => {
    const current = now();
    if (current?.kind !== "track") return;
    const key = itemKey(current.track);
    let queue = current.queue();
    if (current.track.kind === "track" && modes().shuffle) {
      const remaining = new Map(queue.map((t) => [itemKey(t), t]));
      const known = order.flatMap((k) => {
        const t = remaining.get(k);
        remaining.delete(k);
        return t ? [t] : [];
      });
      if (!known.length && remaining.delete(key)) known.push(current.track);
      const added = [...remaining.values()];
      for (let i = added.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [added[i], added[j]] = [added[j], added[i]];
      }
      queue = [...known, ...added];
      order = queue.map(itemKey);
    } else order = [];
    return { queue, index: queue.findIndex((track) => itemKey(track) === key) };
  });
  const neighbour = (step: number) => {
    const position = queuePosition();
    if (!position || position.index < 0) return;
    const { queue, index } = position;
    const target = index + step;
    return queue[
      queue[index]?.kind === "track" && modes().repeat
        ? (target + queue.length) % queue.length
        : target
    ];
  };

  function playTrack(track: Playable, queue: () => readonly Playable[], automatic = false) {
    if (!automatic) skipped = 0;
    // The person's own Music stream plays every song in place of YouTube.
    const own = providers().find((p) => p.space === "music" && isDirectStream(p.mode, p.url));
    const url =
      track.kind !== "track"
        ? track.url
        : own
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
    playTrack: (track: Playable, queue: () => readonly Playable[]) => {
      order = [];
      // Keep spoken audio in order after leaving the show or book.
      const chaptersOrEpisodes = track.kind !== "track" ? queue() : undefined;
      playTrack(track, chaptersOrEpisodes ? () => chaptersOrEpisodes : queue);
    },
    playMix(mix: Mix, audio: AmbientEngine) {
      const fresh = engine !== audio;
      try {
        audio.update(mix);
      } catch (error) {
        if (fresh) void audio.close();
        throw error;
      }
      setNow({ kind: "ambient", mix, engine: audio });
      if (fresh)
        return audio.play().then(() => {
          if (engine === audio) setPlaying(true);
        });
    },
    async toggleMix() {
      const active = engine;
      if (!active) return;
      const wasPlaying = playing();
      if (wasPlaying) await active.pause();
      else await active.play();
      if (engine === active) setPlaying(!wasPlaying);
    },
    playBroadcast(item: Broadcast, stream: Stream) {
      setPlaying(false);
      setNow({ kind: "broadcast", item, stream });
    },
    openEmbed(name: string, url: string) {
      setPlaying(false);
      setNow({ kind: "video", name, url, embedded: true, sandbox: true });
    },
    openProvider(name: string, provider: Provider, url: string) {
      const direct = isDirectStream(provider.mode, url);
      if (!direct && provider.mode !== "embed") return openExternal(url);
      setPlaying(false);
      setNow({ kind: "video", name, url, embedded: !direct, sandbox: provider.sandbox !== false });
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
      if (
        current?.kind !== "track" ||
        current.track.kind === "chapter" ||
        !current.automatic ||
        !target ||
        ++skipped > MAX_SKIPS
      )
        return false;
      playTrack(target, current.queue, true);
      return true;
    },
  };
}
