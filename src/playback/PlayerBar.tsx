// The bar at the bottom while something plays: songs through YouTube or a
// provider's stream, and radio and television streams.
import {
  createEffect,
  createMemo,
  createSignal,
  Match,
  For,
  onSettled,
  Show,
  Switch,
  useContext,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import ChevronLeft from "@lucide/solid/icons/chevron-left";
import ChevronRight from "@lucide/solid/icons/chevron-right";
import Download from "@lucide/solid/icons/download";
import ExternalLink from "@lucide/solid/icons/external-link";
import Pause from "@lucide/solid/icons/pause";
import PictureInPicture2 from "@lucide/solid/icons/picture-in-picture-2";
import Play from "@lucide/solid/icons/play";
import Shuffle from "@lucide/solid/icons/shuffle";
import Repeat from "@lucide/solid/icons/repeat";
import X from "@lucide/solid/icons/x";
import { AppContext } from "../app/context";
import { audioBookmark } from "../storage";
import { download } from "../lib/download";
import { clock, joinInfo } from "../lib/text";
import { openExternal } from "../lib/url";
import type { Broadcast, Stream, Playable } from "../media";
import { isHlsUrl } from "../providers/provider";
import { Flag } from "../ui/Flag";
import { isBlockedHere, playlistFile, playlistName, startStream } from "./stream";
import { createYouTubePlayer, type YouTubeControl } from "./youtube";

// A floating panel above the bottom edge, and above the space tabs on narrow screens.
const barClass =
  "fixed bottom-(--bar-bottom) left-1/2 z-[46] flex min-h-(--spacing-bar) w-[min(720px,94vw)] -translate-x-1/2 items-center gap-3.5 rounded-[20px] border border-edge bg-panel px-3 py-2 shadow-float max-md:gap-1";
// Phones: the title and the close button on top, the transport below.
const queueBarClass =
  "w-[min(820px,94vw)] gap-1 max-sm:grid max-sm:grid-cols-[40px_minmax(0,1fr)_40px] max-sm:gap-0";
// Phones: the station and the close button on top, the transport across the row below.
const liveBarClass = "max-sm:flex-wrap max-sm:gap-y-1";
// YouTube asks for a visible, uncovered video of at least 200 by 200 pixels: no rounded
// corners, and beside the bar on wide screens, above it otherwise.
const videoClass =
  "fixed right-[max(3vw,calc(50vw-410px))] bottom-[calc(var(--bar-bottom)+var(--spacing-bar)+8px)] z-[46] h-(--spacing-video) w-[min(94vw,356px)] bg-black shadow-float outline outline-edge min-[1580px]:right-auto min-[1580px]:bottom-(--bar-bottom) min-[1580px]:left-[calc(50vw+420px)] max-sm:bottom-[calc(var(--bar-bottom)+106px)]";
const roundButton =
  "grid size-[34px] shrink-0 place-items-center rounded-full text-white hover:bg-white/10 max-sm:w-7";

export default function PlayerBar() {
  const app = useContext(AppContext);
  const now = app.player.now;
  createEffect(
    () => app.player.playing() && !!now(),
    (playing) => {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (!playing || !session) return;
      const previous = session.type;
      session.type = "playback";
      return () => {
        if (session.type === "playback") session.type = previous;
      };
    },
  );
  const youtubeTrack = () => {
    const current = now();
    return current?.kind === "track" && !current.url ? current.track : undefined;
  };
  // Each stream gets a fresh media element; a new value restarts it.
  const stream = createMemo(() => {
    const current = now();
    if (current?.kind === "track" && current.url)
      return {
        kind: "track" as const,
        track: current.track,
        url: current.url,
        hls: isHlsUrl(current.url),
      };
    if (current?.kind === "broadcast")
      return {
        kind: "broadcast" as const,
        item: current.item,
        url: current.stream.url,
        hls: !!current.stream.hls,
        stream: current.stream,
      };
  });
  return (
    <Switch>
      <Match when={now()?.kind === "ambient"}>
        <AmbientBar />
      </Match>
      <Match when={youtubeTrack() !== undefined}>
        <YouTubeBar />
      </Match>
      <Match when={stream()} keyed>
        {(source) => <StreamBar source={source} />}
      </Match>
    </Switch>
  );
}

function AmbientBar() {
  const app = useContext(AppContext);
  const mix = () => {
    const now = app.player.now();
    return now?.kind === "ambient" ? now.mix : undefined;
  };
  return (
    <div class={barClass} role="region" aria-label="Player">
      <button
        type="button"
        class="icon-btn size-10"
        aria-label={app.player.playing() ? "Pause" : "Play"}
        onClick={() => app.player.toggleMix().catch(() => app.notify("Couldn’t change playback."))}
      >
        <Show when={app.player.playing()} fallback={<Play size={19} />}>
          <Pause size={19} />
        </Show>
      </button>
      <a class="min-w-0 flex-1 hover:text-accent" href="/radio?catalog=ambient">
        <p class="truncate font-semibold">{mix()?.name}</p>
        <p class="text-sm text-muted">Ambient · Edit mix</p>
      </a>
      <CloseButton />
    </div>
  );
}

/** Name and artist, or a problem with playing it in their place. */
function TrackInfo(props: { track: Playable; note?: string }) {
  const app = useContext(AppContext);
  return (
    <div class="flex min-w-0 flex-1 items-center max-sm:col-span-2 max-sm:row-start-1">
      <div class="mr-1.5 min-w-0 flex-1 max-sm:px-2">
        <p class="truncate font-semibold">{props.track.name}</p>
        <p class={["truncate text-sm", props.note ? "text-accent" : "text-muted"]}>
          {props.note || joinInfo(props.track.artist, props.track.album)}
        </p>
      </div>
      <Show when={props.track.kind === "track"}>
        <For each={["shuffle", "repeat"] as const}>
          {(mode) => (
            <button
              type="button"
              class="icon-btn size-10"
              aria-label={mode === "shuffle" ? "Shuffle" : "Repeat queue"}
              title={mode === "shuffle" ? "Shuffle" : "Repeat queue"}
              aria-pressed={app.settings.settings()[mode] ? "true" : "false"}
              onClick={() =>
                app.settings
                  .togglePlayback(mode)
                  .catch(() => app.notify("Couldn’t save playback preferences."))
              }
            >
              {mode === "shuffle" ? <Shuffle size={17} /> : <Repeat size={17} />}
            </button>
          )}
        </For>
      </Show>
    </div>
  );
}

function SkipButton(props: { step: 1 | -1 }) {
  const app = useContext(AppContext);
  const back = props.step === -1;
  return (
    <button
      type="button"
      class={[
        "icon-btn size-10",
        back ? "max-sm:col-start-1 max-sm:row-start-2" : "max-sm:col-start-3 max-sm:row-start-2",
      ]}
      aria-label={back ? "Previous" : "Next"}
      disabled={!(back ? app.player.hasPrevious() : app.player.hasNext())}
      onClick={() => app.player.skip(props.step)}
    >
      <Show when={back} fallback={<ChevronRight size={20} />}>
        <ChevronLeft size={20} />
      </Show>
    </button>
  );
}

/** Play, time and seek, sized and shaped like the browser's own audio controls. */
function Transport(props: {
  playing: boolean;
  onToggle: () => void;
  time: number;
  /** Zero for a live stream, which has no end to seek to. */
  duration: number;
  onSeek?: (seconds: number) => void;
  children?: JSX.Element;
}) {
  const played = () => (props.duration ? (100 * props.time) / props.duration : 0);
  return (
    <div class="flex h-10 w-[min(46%,365px)] flex-none items-center gap-1.5 rounded-[20px] bg-[#3b3b3b] px-2 max-sm:order-last max-sm:col-start-2 max-sm:row-start-2 max-sm:w-full max-sm:gap-0 max-sm:px-0.5">
      <button
        type="button"
        class={roundButton}
        aria-label={props.playing ? "Pause" : "Play"}
        onClick={() => props.onToggle()}
      >
        <Show when={props.playing} fallback={<Play size={18} fill="currentColor" />}>
          <Pause size={18} fill="currentColor" />
        </Show>
      </button>
      <span class="text-sm whitespace-nowrap tabular-nums max-sm:text-xs">
        {clock(props.time)}
        <Show when={props.duration > 0}> / {clock(props.duration)}</Show>
      </span>
      <Show when={props.onSeek && props.duration > 0} fallback={<span class="flex-1" />}>
        <input
          type="range"
          min="0"
          max={Math.max(1, props.duration)}
          step="1"
          value={props.time}
          aria-label="Position"
          class="seek mx-1 min-w-0 flex-1"
          style={{ "--played": played() + "%" }}
          onChange={(event) => props.onSeek?.(Number(event.currentTarget.value))}
        />
      </Show>
      {props.children}
    </div>
  );
}

function VideoToggle(props: { visible: boolean; onToggle: () => void }) {
  const label = () => (props.visible ? "Hide the video" : "Show the video");
  return (
    <button
      type="button"
      class={[roundButton, "aria-pressed:text-accent"]}
      aria-pressed={props.visible ? "true" : "false"}
      aria-label={label()}
      title={label()}
      onClick={() => props.onToggle()}
    >
      <PictureInPicture2 size={18} />
    </button>
  );
}

// Whether a TV channel's video shows. It lasts the visit, so the next channel keeps the choice.
const [tvVisible, setTvVisible] = createSignal(true);

const CloseButton = () => {
  const app = useContext(AppContext);
  return (
    <button
      type="button"
      class="icon-btn size-10 max-sm:col-start-3 max-sm:row-start-1"
      aria-label="Stop and close the player"
      onClick={() => app.player.stop()}
    >
      <X size={20} />
    </button>
  );
};

function YouTubeBar() {
  const app = useContext(AppContext);
  let box!: HTMLDivElement;
  let youtube: YouTubeControl | undefined;
  const [time, setTime] = createSignal(0);
  const [duration, setDuration] = createSignal(0);
  const [blocked, setBlocked] = createSignal(false);
  const track = () => {
    const current = app.player.now();
    return current?.kind === "track" && "videoId" in current.track ? current.track : undefined;
  };
  const visible = () => app.settings.settings().videoVisible;

  onSettled(() => {
    youtube = createYouTubePlayer(box, {
      onPlaying(playing) {
        setBlocked(false);
        app.player.reportPlaying(playing);
      },
      onEnd: () => app.player.trackEnded(),
      onError(message) {
        if (!app.player.trackFailed()) app.notify(message);
      },
      onBlocked: () => setBlocked(true),
    });
    const id = track()?.videoId;
    if (id) youtube.load(id);
    const timer = setInterval(() => {
      setTime(youtube?.time() ?? 0);
      setDuration(youtube?.duration() ?? 0);
    }, 500);
    return () => {
      clearInterval(timer);
      youtube?.destroy();
    };
  });
  createEffect(app.player.now, (current) => {
    if (
      current?.kind === "track" &&
      "videoId" in current.track &&
      current.track.videoId &&
      !current.url
    )
      youtube?.load(current.track.videoId);
  });

  return (
    <>
      <div
        ref={box}
        class={videoClass}
        style={{ visibility: visible() || blocked() ? "visible" : "hidden" }}
        aria-hidden={visible() || blocked() ? undefined : "true"}
      />
      <div class={[barClass, queueBarClass]} role="region" aria-label="Player">
        <Show when={track()}>
          {(current) => (
            <TrackInfo
              track={current()}
              note={blocked() ? "Press play on the video to start." : undefined}
            />
          )}
        </Show>
        <SkipButton step={-1} />
        <Transport
          playing={app.player.playing()}
          onToggle={() => (app.player.playing() ? youtube?.pause() : youtube?.play())}
          time={time()}
          duration={duration()}
          onSeek={(seconds) => youtube?.seek(seconds)}
        >
          <VideoToggle
            visible={visible()}
            onToggle={() =>
              app.settings
                .setVideoVisible(!visible())
                .catch(() => app.notify("Couldn’t save this choice."))
            }
          />
        </Transport>
        <SkipButton step={1} />
        <CloseButton />
      </div>
    </>
  );
}

type Source =
  | { kind: "track"; track: Playable; url: string; hls: boolean }
  | { kind: "broadcast"; item: Broadcast; stream: Stream; url: string; hls: boolean };

function rememberPosition(media: HTMLMediaElement, track: Exclude<Playable, { kind: "track" }>) {
  const bookmark = audioBookmark(track);
  let disposed = false;
  let last = 0;
  const resume = () => {
    void bookmark.read().then((seconds) => {
      if (!disposed && track.kind === "chapter" && seconds === undefined && media.currentTime < 1)
        bookmark.save(0);
      if (
        !disposed &&
        media.currentTime < 1 &&
        typeof seconds === "number" &&
        seconds > 0 &&
        seconds < media.duration
      )
        media.currentTime = seconds;
    });
  };
  function save() {
    if (media.ended) {
      bookmark.finish();
      return;
    }
    if (media.currentTime > 0 && media.currentTime !== last) {
      last = media.currentTime;
      bookmark.save(last);
    }
  }
  const tick = () => {
    if (Math.abs(media.currentTime - last) >= 10) save();
  };
  media.addEventListener("loadedmetadata", resume, { once: true });
  media.addEventListener("timeupdate", tick);
  media.addEventListener("pause", save);
  media.addEventListener("ended", save);
  window.addEventListener("pagehide", save);
  return () => {
    disposed = true;
    save();
    window.removeEventListener("pagehide", save);
    media.removeEventListener("loadedmetadata", resume);
    media.removeEventListener("timeupdate", tick);
    media.removeEventListener("pause", save);
    media.removeEventListener("ended", save);
  };
}

function StreamBar(props: { source: Source }) {
  const app = useContext(AppContext);
  const source = props.source;
  const video =
    source.kind === "broadcast"
      ? source.item.space === "television"
      : source.track.kind === "performance" && source.track.video;
  let media!: HTMLMediaElement;
  const [playing, setPlaying] = createSignal(false);
  const [problem, setProblem] = createSignal(
    isBlockedHere(source.url)
      ? "This stream uses HTTP, which an HTTPS page can’t play. Open it in a player instead."
      : "",
  );
  const [time, setTime] = createSignal(0);
  const [duration, setDuration] = createSignal(0);
  const title = source.kind === "track" ? source.track.name : source.item.name;

  onSettled(() => {
    if (problem()) return;
    const release =
      source.kind === "track" && source.track.kind !== "track"
        ? rememberPosition(media, source.track)
        : undefined;
    const stop = startStream(media, source.url, source.hls, (reason) => {
      setPlaying(false);
      if (source.kind === "broadcast") return setProblem(reason);
      if (!app.player.trackFailed()) {
        if (source.track.kind === "chapter") setProblem(reason);
        else app.notify(reason);
      }
    });
    const timer = setInterval(() => {
      setTime(media.currentTime);
      setDuration(Number.isFinite(media.duration) ? media.duration : 0);
    }, 500);
    return () => {
      clearInterval(timer);
      release?.();
      stop();
    };
  });
  const media$ = {
    ref: (element: HTMLMediaElement) => (media = element),
    onPlay: () => {
      setPlaying(true);
      setProblem("");
      app.player.reportPlaying(true);
    },
    onPause: () => {
      setPlaying(false);
      app.player.reportPlaying(false);
    },
    onEnded: () => source.kind === "track" && app.player.trackEnded(),
  };
  const toggle = () =>
    media.paused
      ? void media.play().catch(() => setProblem("This stream can’t be played here."))
      : media.pause();

  return (
    <>
      <Show
        when={video}
        fallback={
          <audio
            ref={media$.ref}
            onPlay={media$.onPlay}
            onPause={media$.onPause}
            onEnded={media$.onEnded}
            preload="none"
          />
        }
      >
        {/* Hidden, not removed: the sound goes on. */}
        <div class={videoClass} style={{ visibility: tvVisible() ? "visible" : "hidden" }}>
          <video
            ref={media$.ref}
            onPlay={media$.onPlay}
            onPause={media$.onPause}
            onEnded={media$.onEnded}
            class="size-full"
            playsinline
            controls
            title={title}
          />
        </div>
      </Show>
      <div
        class={[barClass, source.kind === "track" ? queueBarClass : liveBarClass]}
        role="region"
        aria-label="Player"
      >
        <Show
          when={source.kind === "broadcast" && source}
          fallback={source.kind === "track" && <TrackInfo track={source.track} note={problem()} />}
        >
          {(b) => (
            <div class="mr-1.5 min-w-0 flex-1 max-sm:pl-2">
              <p class="truncate font-semibold">{b().item.name}</p>
              <p
                class={[
                  "flex items-center gap-1.5 text-sm",
                  problem() ? "text-accent" : "text-muted",
                ]}
              >
                <Show when={!problem() && b().item.country}>{(c) => <Flag country={c()} />}</Show>
                <span class="truncate">{problem() || b().item.details || b().stream.label}</span>
              </p>
            </div>
          )}
        </Show>
        <Show when={source.kind === "track"}>
          <SkipButton step={-1} />
        </Show>
        <Transport
          playing={playing()}
          onToggle={toggle}
          time={time()}
          duration={duration()}
          onSeek={source.kind === "track" ? (seconds) => (media.currentTime = seconds) : undefined}
        >
          <Show when={video}>
            <VideoToggle visible={tvVisible()} onToggle={() => setTvVisible(!tvVisible())} />
          </Show>
        </Transport>
        <Show when={source.kind === "track"}>
          <SkipButton step={1} />
        </Show>
        <Show when={source.kind === "broadcast"}>
          <button
            type="button"
            class="icon-btn size-10"
            aria-label="Open the stream in a new tab"
            title="Open in a new tab"
            onClick={() => openExternal(source.url)}
          >
            <ExternalLink size={18} />
          </button>
          <button
            type="button"
            class="icon-btn size-10 max-sm:hidden"
            aria-label="Download a playlist file"
            title="Playlist file"
            onClick={() =>
              download(playlistName(title), playlistFile(title, source.url), "audio/x-mpegurl")
            }
          >
            <Download size={18} />
          </button>
        </Show>
        <CloseButton />
      </div>
    </>
  );
}
