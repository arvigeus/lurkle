// Direct streams in the browser's own media element, with hls.js only where needed.
import { isHlsUrl } from "../providers/provider";

/**
 * Whether the browser plays HLS itself, as Safari and recent Chrome and Edge do.
 * Its own player needs no CORS headers from the stream's server, unlike hls.js.
 */
export const playsHls = () =>
  !!document.createElement("video").canPlayType("application/vnd.apple.mpegurl");

/** An HTTPS page can't load HTTP media. */
export const isBlockedHere = (url: string) =>
  location.protocol === "https:" && url.startsWith("http:");

/**
 * Play `url` in `media`. `fail` runs when the stream can't play, until the
 * returned stop function runs.
 */
export function startStream(
  media: HTMLMediaElement,
  url: string,
  hls: boolean,
  fail: (reason: string) => void,
) {
  let stopped = false;
  let destroyHls: (() => void) | undefined;
  const report = (reason: string) => !stopped && fail(reason);
  media.onerror = () => report("This stream can’t be played here.");
  const play = () =>
    media.play().catch((error: unknown) => {
      // An autoplay refusal leaves the controls for the person to press play.
      if (error instanceof DOMException && error.name === "NotSupportedError")
        report("This stream can’t be played here.");
    });

  if ((hls || isHlsUrl(url)) && !playsHls()) {
    // hls.js reads the stream with fetch, which works only when its server allows CORS.
    import("hls.js/light")
      .then(({ default: Hls }) => {
        if (stopped) return;
        if (!Hls.isSupported()) return report("This browser can’t play this stream.");
        const player = new Hls();
        destroyHls = () => player.destroy();
        player.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal)
            report("The stream stopped. Its server may not allow playback from other sites.");
        });
        player.loadSource(url);
        player.attachMedia(media);
        void play();
      })
      .catch(() => report("Couldn’t load the stream player."));
  } else {
    media.src = url;
    void play();
  }

  return function stop() {
    stopped = true;
    media.onerror = null;
    destroyHls?.();
    media.pause();
    media.removeAttribute("src");
    media.load();
  };
}

/**
 * A playlist with one stream, for VLC, mpv and the like, which play streams that
 * browsers refuse. A line break in the title would start another entry.
 */
export const playlistFile = (title: string, url: string) =>
  `#EXTM3U\n#EXTINF:-1,${title.replace(/\s+/g, " ").trim()}\n${url}\n`;

/** File name for a playlist, without characters that file systems reject. */
export const playlistName = (title: string) =>
  (title
    // Characters file systems refuse, control characters included.
    // oxlint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim() || "Stream") + ".m3u";
