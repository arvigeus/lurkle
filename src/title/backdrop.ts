import { createEffect } from "solid-js";
import { secure } from "../lib/url";
import type { Title } from "../media";

// Keep the preview timer independent of the details request and any changes to its image URL.
export function createBackdrop(
  layer: () => HTMLDivElement,
  props: { film?: Title; poster?: string; src?: string },
) {
  let current: HTMLImageElement | undefined;
  createEffect(
    () => [props.film, secure(props.poster)] as const,
    ([film, poster]) => {
      current = undefined;
      layer().replaceChildren();
      if (!poster) return;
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
      preview.src = poster;
      const timer = film
        ? setTimeout(() => {
            elapsed = true;
            show();
          }, 150)
        : undefined;
      return () => {
        clearTimeout(timer);
        preview.onload = null;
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
