import { createRoot, createSignal, flush } from "solid-js";
import { afterEach, expect, it, vi } from "vite-plus/test";
import type { Title } from "../media";
import { createBackdrop } from "./backdrop";

const images: MockImage[] = [];
class MockImage {
  constructor() {
    images.push(this);
  }
  complete = true;
  naturalWidth = 20;
  src = "";
  onerror?: () => void;
  onload?: () => void;
  animate = vi.fn(() => ({}));
  remove = vi.fn();
}

function setup() {
  vi.useFakeTimers();
  vi.stubGlobal("Image", MockImage);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const append = vi.fn();
  const layer = { append, replaceChildren: vi.fn() } as unknown as HTMLDivElement;
  const [src, setSrc] = createSignal<string>();
  const dispose = createRoot((stop) => {
    createBackdrop(() => layer, {
      film: {} as Title,
      poster: "https://example.org/p",
      get src() {
        return src();
      },
    });
    return stop;
  });
  flush();
  images[0].onload?.();
  return {
    append,
    dispose,
    load: () => {
      setSrc("https://example.org/bg");
      flush();
      images[1].onload?.();
    },
  };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  images.length = 0;
});

it("skips the poster and fade for fast backdrops", () => {
  const { append, load, dispose } = setup();
  vi.advanceTimersByTime(149);
  load();
  vi.advanceTimersByTime(500);
  expect(append).toHaveBeenCalledExactlyOnceWith(images[1]);
  expect(images[1].animate).not.toHaveBeenCalled();
  dispose();
});
it("keeps the preview until the delayed backdrop fades over it", () => {
  const { append, load, dispose } = setup();
  vi.advanceTimersByTime(149);
  expect(append).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(append).toHaveBeenCalledWith(images[0]);
  load();
  expect(images[1].animate).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ duration: 420 }),
  );
  expect(images[0].remove).not.toHaveBeenCalled();
  dispose();
});

it("falls back from missing box art to the title screen and then gameplay", () => {
  vi.stubGlobal("Image", MockImage);
  const append = vi.fn();
  const layer = { append, replaceChildren: vi.fn() } as unknown as HTMLDivElement;
  const poster = [
    "https://example.org/box",
    "https://example.org/title",
    "https://example.org/snap",
  ];
  const dispose = createRoot((stop) => {
    createBackdrop(() => layer, { poster });
    return stop;
  });
  flush();
  const preview = images[0];
  expect(preview.src).toBe(poster[0]);
  preview.onerror?.();
  expect(preview.src).toBe(poster[1]);
  preview.onerror?.();
  expect(preview.src).toBe(poster[2]);
  preview.onload?.();
  expect(append).toHaveBeenCalledExactlyOnceWith(preview);
  dispose();
});
