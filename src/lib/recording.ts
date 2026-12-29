import type { Recording } from "../media";

export const presets: Partial<Record<number, Recording>> = {
  9: {
    source: "freesound",
    id: 717845,
    name: "Thunder",
    artist: "TRP",
    license: "CC0",
    duration: 177.62,
    url: "https://cdn.freesound.org/previews/717/717845_97550-hq.mp3",
  },
  10: {
    source: "freesound",
    id: 823831,
    name: "Café",
    artist: "Ultra-Edward",
    license: "CC0",
    duration: 60,
    url: "https://cdn.freesound.org/previews/823/823831_16786392-hq.mp3",
  },
};
export function validRecording(clip: Recording) {
  if (
    !clip.name ||
    !clip.artist ||
    !(clip.duration >= 3 && clip.duration <= 180) ||
    !/^(CC0|Public domain|CC BY(-SA)? [1-4]\.[05])$/.test(clip.license)
  )
    return false;
  if (clip.source === "freesound")
    return (
      !Object.values(presets).some((p) => p?.id === clip.id) &&
      /^https:\/\/cdn\.freesound\.org\/previews\/\d+\/\d+_\d+-hq\.mp3$/.test(clip.url) &&
      clip.url.includes("/" + clip.id + "_")
    );
  return /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[a-f0-9]\/[a-f0-9]{2}\/[^/?#\\\s]+\.(ogg|oga|wav|mp3|flac|opus)$/i.test(
    clip.url,
  );
}
export function credit(clip: Recording) {
  return clip.source === "commons"
    ? "https://commons.wikimedia.org/?curid=" + clip.id
    : "https://freesound.org/people/" +
        encodeURIComponent(clip.artist) +
        "/sounds/" +
        clip.id +
        "/";
}
