import { createEffect, createSignal, For, onSettled, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import ArrowLeft from "@lucide/solid/icons/arrow-left";
import Gamepad from "@lucide/solid/icons/gamepad-2";

import { Lightbox } from "../ui/Lightbox";
import { loadDetails, systems, thumbnail, type Details, type Game } from "./catalog";
import { cover } from "./library";

export const systemLabel = (name: string) =>
  name === "Nintendo Entertainment System"
    ? "NES"
    : name === "Super Nintendo Entertainment System"
      ? "SNES"
      : name;

export function GameArt(props: { game: Game; class: string }) {
  const [attempt, setAttempt] = createSignal(() => (cover(props.game), 0));
  const image = () => {
    const game = props.game;
    if (!attempt()) return cover(game);
    if (game.url) {
      if (attempt() === 1 && game.art && game.icon) return game.icon;
      if (attempt() === Number(!!game.art) + Number(!!game.icon))
        return new URL("/favicon.ico", game.url).href;
    } else if (game.crc) {
      if (attempt() === 1) return thumbnail(game.system, game.title, "Logos");
      if (attempt() === 2) return thumbnail(game.system, game.title, "Titles");
    }
  };
  return (
    <div
      class={[
        "grid place-items-center overflow-hidden rounded-card",
        (!image() || (props.game.url && (!props.game.art || attempt() > 0))) && "bg-raised",
        props.class,
      ]}
    >
      <Show
        when={image()}
        keyed
        fallback={<Gamepad class="text-muted" size={42} aria-hidden="true" />}
      >
        {(url) => (
          <img
            src={url}
            alt=""
            loading="lazy"
            decoding="async"
            class={[
              "size-full object-contain",
              props.game.url && (!props.game.art || attempt() > 0) && "max-h-12 max-w-12",
            ]}
            onError={() => setAttempt((n) => n + 1)}
          />
        )}
      </Show>
    </div>
  );
}

export function GamePage(props: { game: Game; back: () => void; children: JSX.Element }) {
  const [logo, setLogo] = createSignal<string>();
  const [details, setDetails] = createSignal<Details>({});
  const [pictures, setPictures] = createSignal<string[]>([]);
  const [zoom, setZoom] = createSignal<number>();
  let back!: HTMLButtonElement;
  onSettled(() => {
    const previous = document.activeElement;
    back.focus({ preventScroll: true });
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) props.back();
    }
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  });
  createEffect(
    () => [props.game.crc, props.game.system, props.game.title] as const,
    ([crc]) => {
      setLogo(undefined);
      setDetails({});
      setPictures([]);
      setZoom(undefined);
      const system = systems.find((s) => s.name === props.game.system);
      if (!system?.catalog || !crc) return;
      let active = true;
      void loadDetails(system, crc).then((data) => {
        if (active) setDetails(data);
      });
      for (const kind of ["Logos", "Titles", "Snaps"] as const) {
        const image = new Image();
        image.onload = () => {
          if (!active) return;
          if (kind === "Logos") setLogo(image.src);
          else setPictures((old) => [...old, image.src]);
        };
        image.src = thumbnail(system.name, props.game.title, kind);
      }
      return () => {
        active = false;
      };
    },
  );
  const release = () => {
    const { releaseyear: year, releasemonth: month } = details();
    if (!year || !month || +month < 1 || +month > 12 || !Number.isInteger(+month)) return year;
    return new Date(+year, +month - 1).toLocaleString(undefined, {
      year: "numeric",
      month: "long",
    });
  };
  const facts = () =>
    [
      ["Released", release()],
      ["Genre", details().genre],
      ["Players", details().maxusers],
      ["Developer", details().developer],
      ["Publisher", details().publisher],
      ["Region", props.game.region],
      ["Languages", props.game.language],
      ["Serial", props.game.serial],
    ].filter((row) => row[1]);
  return (
    <section
      data-title-page
      aria-label="Game details"
      class="fixed inset-0 z-[45] overflow-y-auto overscroll-contain bg-deep text-fg"
    >
      <div class="mx-auto w-[min(1440px,100%-96px)] pt-5 pb-36 max-md:w-[calc(100%-36px)] max-md:pt-[max(8px,env(safe-area-inset-top))]">
        <div class="sticky top-0 z-10 -ml-2 flex items-center gap-2 bg-deep/95 py-1 font-semibold">
          <button
            class="icon-btn"
            ref={back}
            aria-label="Back to games"
            onClick={() => props.back()}
          >
            <ArrowLeft size={22} />
          </button>
          Games
        </div>
        <div class="mt-6 grid items-start gap-8 md:grid-cols-[minmax(240px,32%)_1fr] lg:gap-14">
          <GameArt
            game={props.game}
            class="mx-auto aspect-square w-full drop-shadow-xl max-md:max-w-56"
          />
          <div class="min-w-0 space-y-6 wrap-anywhere">
            <div>
              <Show when={logo()}>
                {(src) => (
                  <img src={src()} alt="" class="mb-5 max-h-32 max-w-full object-contain" />
                )}
              </Show>
              <h1
                class={
                  logo()
                    ? "text-2xl font-bold tracking-tight lg:text-3xl"
                    : "text-3xl font-bold tracking-tight lg:text-5xl"
                }
              >
                {props.game.title}
              </h1>
              <p class="mt-1.5 text-sm font-semibold text-accent">{props.game.system}</p>
              <Show when={props.game.description}>
                <p class="mt-3 text-muted">{props.game.description}</p>
              </Show>
            </div>
            {props.children}
            <Show when={facts().length}>
              <dl class="grid grid-cols-2 gap-5 border-t border-line pt-6 lg:grid-cols-3">
                <For each={facts()}>
                  {(row) => (
                    <div>
                      <dt class="mb-1 text-sm text-muted">{row[0]}</dt>
                      <dd class="font-medium">{row[1]}</dd>
                    </div>
                  )}
                </For>
              </dl>
            </Show>
            <Show when={pictures().length}>
              <h2 class="mb-3 text-xl font-semibold">Screenshots</h2>
              <div class="flex items-start gap-4">
                <For each={pictures()}>
                  {(src, index) => (
                    <button
                      class="min-w-0 overflow-hidden rounded-card bg-black hover:ring-2 hover:ring-accent"
                      onClick={() => setZoom(index())}
                    >
                      <img
                        src={src}
                        class="max-h-64 w-full object-contain [image-rendering:pixelated]"
                        alt={"Screenshot " + (index() + 1)}
                      />
                    </button>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </div>
      </div>
      <Show when={zoom() !== undefined}>
        <Lightbox images={pictures()} start={zoom() ?? 0} onClose={() => setZoom(undefined)} />
      </Show>
    </section>
  );
}
