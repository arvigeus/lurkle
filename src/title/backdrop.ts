import { createEffect } from "solid-js";
import { secure } from "../lib/url";
import type { Title } from "../media";

export type BackdropProps = {
  film?: Title;
  poster?: string | readonly (string | undefined)[];
  src?: string;
};

// Keep the preview timer independent of the details request and any changes to its image URL.
export function createBackdrop(layer: () => HTMLDivElement, props: BackdropProps) {
  let current: HTMLImageElement | undefined;
  createEffect(
    () => [props.film, props.poster] as const,
    ([film, poster]) => {
      current = undefined;
      layer().replaceChildren();
      const candidates = (Array.isArray(poster) ? poster : [poster])
        .map(secure)
        .filter((url): url is string => !!url);
      if (!candidates.length) return;
      const preview = new Image();
      preview.className = "title-preview opacity-50";
      let elapsed = !film;
      const show = () => {
        if (!current && elapsed && preview.complete && preview.naturalWidth) {
          current = preview;
          layer().append(preview);
        }
      };
      preview.onload = show;
      let index = 0;
      preview.onerror = () => {
        if (!current && ++index < candidates.length) preview.src = candidates[index];
      };
      preview.src = candidates[0];
      const timer = film
        ? setTimeout(() => {
            elapsed = true;
            show();
          }, 150)
        : undefined;
      return () => {
        clearTimeout(timer);
        preview.onload = null;
        preview.onerror = null;
      };
    },
  );
  createEffect(
    () => [props.film, secure(props.src)] as const,
    ([, src]) => {
      if (!src || current?.src === src) return;
      const image = new Image();
      image.className = "title-landscape";
      image.onload = () => {
        const previous = current;
        current = image;
        layer().append(image);
        if (!previous || matchMedia("(prefers-reduced-motion: reduce)").matches) {
          previous?.remove();
          return;
        }
        const fade = image.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 420,
          easing: "ease-in-out",
        });
        fade.onfinish = () => previous.remove();
      };
      image.src = src;
      return () => {
        image.onload = null;
      };
    },
  );
}
