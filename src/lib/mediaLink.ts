import { secure, siteName, youtubeVideo } from "./url";

// Only known player origins get an iframe. Other pages stay ordinary links.
export function mediaLink(address: string) {
  const href = secure(address);
  if (!href) return;
  const url = new URL(href);
  const host = siteName(href);
  const path = url.pathname;
  if (["youtube.com", "music.youtube.com", "youtube-nocookie.com", "youtu.be"].includes(host)) {
    const id =
      host === "youtu.be"
        ? path.slice(1)
        : path === "/watch"
          ? url.searchParams.get("v")
          : /^\/(?:shorts|embed|live)\/([\w-]+)/.exec(path)?.[1];
    if (id && id !== "videoseries" && youtubeVideo(id))
      return { kind: "youtube" as const, videoId: id };
    const list = url.searchParams.get("list");
    if (list && /^[\w-]{10,100}$/.test(list))
      return {
        kind: "embed" as const,
        url: "https://www.youtube.com/embed/videoseries?list=" + list,
      };
  }
  const archive = /^\/(?:details|embed)\/([\w-][\w.-]*)\/?$/.exec(path);
  if (host === "archive.org" && archive)
    return { kind: "embed" as const, url: "https://archive.org/embed/" + archive[1] };
  const vimeo = /^\/(?:video\/)?(\d+)\/?$/.exec(path);
  if ((host === "vimeo.com" || host === "player.vimeo.com") && vimeo && !url.search)
    return { kind: "embed" as const, url: "https://player.vimeo.com/video/" + vimeo[1] };
  const video = /\.(mp4|m4v|webm|m3u8|ogv)$/i.test(path);
  if (video || /\.(mp3|ogg|opus|m4a|aac|wav|flac)$/i.test(path))
    return { kind: "direct" as const, url: href, video };
  return { kind: "external" as const, url: href };
}
