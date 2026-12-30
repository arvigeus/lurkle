export interface ChartEntry {
  id?: { attributes?: { "im:id": string }; label: string };
  "im:releaseDate"?: { label: string };
  "im:name"?: { label: string };
  "im:artist"?: { label: string };
  "im:image"?: { label: string }[];
}

export function chartRows(entries?: ChartEntry[] | ChartEntry) {
  if (!entries) return [];
  return (Array.isArray(entries) ? entries : [entries]).flatMap((entry) => {
    const id = entry?.id?.attributes?.["im:id"];
    const name = entry?.["im:name"]?.label;
    if (!id || !name) return [];
    const images = entry["im:image"];
    return [
      {
        id,
        name,
        url: entry.id?.label,
        date: entry["im:releaseDate"]?.label,
        artistName: entry["im:artist"]?.label,
        artworkUrl100: Array.isArray(images) ? images.at(-1)?.label : undefined,
      },
    ];
  });
}
