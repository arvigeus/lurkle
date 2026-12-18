// YouTube's embedded player, wrapped in the few operations the player bar needs.
// One frame plays a whole queue: browsers let a playing frame continue without
// another click.
const HOST = "https://www.youtube-nocookie.com";
const API = "https://www.youtube.com/iframe_api";

const MESSAGES: Record<number, string> = {
  2: "YouTube rejected this track.",
  5: "This browser can’t play the track.",
  100: "This track was removed from YouTube.",
  101: "YouTube doesn’t allow this track here.",
  150: "YouTube doesn’t allow this track here.",
  153: "YouTube couldn’t identify this site.",
};

/** The parts of YouTube's IFrame API that Lurkle uses. */
interface YouTubePlayer {
  loadVideoById(id: string): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
}
interface YouTubeApi {
  Player: new (
    frame: HTMLIFrameElement,
    options: {
      events: {
        onReady: () => void;
        onStateChange: (event: { data: number }) => void;
        onError: (event: { data: number }) => void;
        onAutoplayBlocked: () => void;
      };
    },
  ) => YouTubePlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
}
declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let library: Promise<YouTubeApi> | undefined;
/** YouTube's script loads the first time a track plays, never before. */
function loadLibrary(): Promise<YouTubeApi> {
  library ??= new Promise<YouTubeApi>((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () =>
      window.YT ? resolve(window.YT) : reject(new Error("No YouTube API."));
    const script = document.createElement("script");
    script.src = API;
    script.onerror = () => {
      library = undefined;
      script.remove();
      reject(new Error("Couldn’t load the YouTube player."));
    };
    document.head.append(script);
  });
  return library;
}

function createFrame(videoId: string) {
  const frame = document.createElement("iframe");
  const params = new URLSearchParams({
    enablejsapi: "1",
    origin: location.origin,
    autoplay: "1",
    playsinline: "1",
    rel: "0",
  });
  frame.allowFullscreen = true;
  frame.title = "YouTube player";
  frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  // The page sends no referrer, which YouTube refuses with error 153.
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.className = "size-full";
  frame.src = `${HOST}/embed/${encodeURIComponent(videoId)}?${params}`;
  return frame;
}

export interface YouTubeEvents {
  onPlaying: (playing: boolean) => void;
  onEnd: () => void;
  onError: (message: string) => void;
  /** The browser wants a click on the video before it plays. */
  onBlocked: () => void;
}

export function createYouTubePlayer(container: HTMLElement, events: YouTubeEvents) {
  let player: YouTubePlayer | undefined;
  let ready = false;
  let wanted: string | undefined;
  let destroyed = false;

  async function create(videoId: string) {
    let api: YouTubeApi;
    try {
      api = await loadLibrary();
    } catch (error) {
      events.onError(error instanceof Error ? error.message : "Couldn’t load the YouTube player.");
      return;
    }
    if (destroyed) return;
    const frame = createFrame(videoId);
    container.replaceChildren(frame);
    const created = new api.Player(frame, {
      events: {
        onReady() {
          ready = true;
          // Another track may have been chosen while the frame loaded.
          if (wanted && wanted !== videoId) created.loadVideoById(wanted);
          else created.playVideo();
        },
        onStateChange({ data }) {
          if (destroyed) return;
          if (data === api.PlayerState.PLAYING) events.onPlaying(true);
          if (data === api.PlayerState.PAUSED) events.onPlaying(false);
          if (data === api.PlayerState.ENDED) events.onEnd();
        },
        onAutoplayBlocked: () => !destroyed && events.onBlocked(),
        onError: ({ data }) =>
          !destroyed && events.onError(MESSAGES[data] ?? "This track is unavailable."),
      },
    });
    player = created;
  }

  return {
    load(videoId: string) {
      const first = wanted === undefined;
      wanted = videoId;
      if (first) void create(videoId);
      else if (ready) player?.loadVideoById(videoId);
    },
    play: () => ready && player?.playVideo(),
    pause: () => ready && player?.pauseVideo(),
    seek: (seconds: number) => ready && player?.seekTo(seconds, true),
    time: () => (ready && player?.getCurrentTime()) || 0,
    duration: () => (ready && player?.getDuration()) || 0,
    destroy() {
      destroyed = true;
      player?.destroy();
      container.replaceChildren();
    },
  };
}
export type YouTubeControl = ReturnType<typeof createYouTubePlayer>;
