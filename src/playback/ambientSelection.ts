import { recordingKey, type Recording } from "../media";
import { presets } from "../lib/recording";
import { layers, synthesizedCount } from "./layers";

export type AmbientPin = number | Recording;
export const DEFAULT_AMBIENT_PINS = Array.from({ length: synthesizedCount }, (_, index) => index);
export const ambientPinKey = (pin: AmbientPin) =>
  typeof pin === "number" ? String(pin) : recordingKey(pin);

export function toggleAmbientPin(pins: readonly AmbientPin[], pin: AmbientPin): AmbientPin[] {
  const key = ambientPinKey(pin);
  return pins.some((item) => ambientPinKey(item) === key)
    ? pins.filter((item) => ambientPinKey(item) !== key)
    : [
        ...pins,
        typeof pin === "number"
          ? pin
          : {
              source: pin.source,
              id: pin.id,
              name: pin.name,
              artist: pin.artist,
              license: pin.license,
              url: pin.url,
              duration: pin.duration,
            },
      ];
}

export function visibleLayers(
  pins: readonly AmbientPin[],
  levels: readonly number[],
  online: readonly Recording[],
  search?: (name: string) => boolean,
) {
  const active = levels.flatMap((level, index) => (level ? [presets[index] ?? index] : []));
  const candidates = search
    ? [...DEFAULT_AMBIENT_PINS, ...Object.values(presets), ...pins, ...active, ...online]
    : [...pins, ...active, ...online];
  const unique = new Map<string, AmbientPin>();
  for (const pin of candidates) {
    if (
      pin === undefined ||
      (search && !search(typeof pin === "number" ? layers[pin].join(" ") : pin.name))
    )
      continue;
    unique.set(ambientPinKey(pin), pin);
  }
  return [...unique.values()];
}
