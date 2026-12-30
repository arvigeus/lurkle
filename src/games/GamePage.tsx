import { VideoMenu } from "../title/VideoMenu";
import ExternalLink from "@lucide/solid/icons/external-link";
import { AppContext } from "../app/context";
import { enrich } from "./enrichment";
import type { Enrichment } from "./enrichmentTypes";
import Alert from "@lucide/solid/icons/circle-exclamation-point";
import { firmwareWarning } from "./setup";
import type { Firmware } from "./firmware";
import { createEffect, createSignal, For, onSettled, Show, useContext } from "solid-js";
import type { JSX } from "@solidjs/web";
import { TitleFrame } from "../title/TitleFrame";
import {
  ACTION_ICON,
  Backdrop,
  COLUMN,
  Fact,
  Hero,
  Logo,
  PROSE,
  Tabs,
  useTitleAddress,
} from "../title/parts";
import { joinInfo } from "../lib/text";
import Gamepad from "@lucide/solid/icons/gamepad-2";

import { Lightbox } from "../ui/Lightbox";
import { loadDetails, systems, thumbnail, type Details, type Game } from "./catalog";
import { GameSetup } from "./GameSetup";
import { cover, webArtwork } from "./library";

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
    if (game.url) return webArtwork(game)[attempt()];
    if (!attempt()) return cover(game);
    if (game.crc) {
      if (attempt() === 1) return thumbnail(game.system, game.title, "Logos");
      if (attempt() === 2) return thumbnail(game.system, game.title, "Titles");
    }
  };
  return (
    <div class={["grid place-items-center overflow-hidden rounded-card bg-raised", props.class]}>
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

export function GamePage(props: {
  game: Game;
  back: () => void;
  firmware: Firmware;
  actions: (igdb: () => string | undefined, year: () => string | undefined) => JSX.Element;
  favorite: JSX.Element;
  children: JSX.Element;
}) {
  const app = useContext(AppContext);
  const address = useTitleAddress();
  const platform = () => systems.find((s) => s.name === props.game.system);
  const warning = () => {
    const system = platform();
    return system && firmwareWarning(system, props.game, props.firmware.state());
  };
  const setup = () => address.tab() === "setup" && platform();
  const [details, setDetails] = createSignal<Details>({});
  const [extra, setExtra] = createSignal<Enrichment>({});
  createEffect(
    () => [props.game.id, props.game.crc, app.settings.keys()] as const,
    () => {
      setExtra({});
      const controller = new AbortController();
      void enrich(props.game, controller.signal, app.settings.keys())
        .then((data) => {
          if (!controller.signal.aborted) setExtra(data);
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setExtra({ problem: "Additional game details are temporarily unavailable." });
        });
      return () => controller.abort();
    },
  );
  const [localPictures, setPictures] = createSignal<string[]>([]);
  const pictures = () => [...localPictures(), ...(extra().screenshots ?? [])];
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
    () => [props.game.crc, props.game.system, props.game.title, props.game.id] as const,
    ([crc]) => {
      setDetails({});
      setPictures([]);
      setZoom(undefined);
      const system = systems.find((s) => s.name === props.game.system);
      if (!system?.catalog || !crc) return;
      let active = true;
      void loadDetails(system, crc).then((data) => {
        if (active) setDetails(data);
      });
      for (const kind of ["Titles", "Snaps"] as const) {
        const image = new Image();
        image.onload = () => {
          if (!active) return;
          setPictures((old) => [...old, image.src]);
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
    if (!year || !month || +month < 1 || +month > 12 || !Number.isInteger(+month))
      return year ?? extra().year;
    return new Date(+year, +month - 1).toLocaleString(undefined, {
      year: "numeric",
      month: "long",
    });
  };
  const facts = () =>
    (
      [
        ["Released", release()],
        ["Developer", details().developer ?? extra().developer],
        ["Publisher", details().publisher ?? extra().publisher],
        [
          "Genres",
          details().genre && extra().genres !== details().genre ? extra().genres : undefined,
        ],
        ["Modes", extra().modes],
        ["Franchise", extra().franchises],
        ["IGDB rating", extra().rating],
        ["Region", props.game.region],
        ["Languages", props.game.language],
        ["Serial", props.game.serial],
      ] as const
    ).filter((row) => row[1]);
  const posters = () => {
    const game = props.game;
    if (game.url) return webArtwork(game);
    const art = cover(game);
    if (!game.crc) return art;
    return [
      art,
      thumbnail(game.system, game.title, "Titles"),
      thumbnail(game.system, game.title, "Snaps"),
    ];
  };
  const info = () => {
    const { genre, maxusers } = details();
    return joinInfo(
      props.game.system,
      genre ?? extra().genres,
      maxusers && (maxusers === "1" ? "1 player" : maxusers + " players"),
    );
  };
  return (
    <TitleFrame
      label="Game details"
      space="Games"
      backLabel="Back to games"
      backRef={(button) => {
        back = button;
      }}
      close={props.back}
    >
      <Hero
        item={{ kind: "game", name: props.game.title }}
        backdrop={<Backdrop poster={posters()} />}
        heading={
          <Logo
            name={props.game.title}
            src={
              props.game.crc ? thumbnail(props.game.system, props.game.title, "Logos") : undefined
            }
          />
        }
        info={info()}
        actions={
          <>
            {props.actions(
              () => extra().igdb,
              () => details().releaseyear ?? extra().year,
            )}
            <VideoMenu game videos={extra().videos ?? []} />
            <Show when={extra().igdb}>
              {(link) => (
                <a
                  class={["icon-btn", ACTION_ICON]}
                  href={link()}
                  title="View on IGDB"
                  aria-label="View on IGDB"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink size={18} />
                </a>
              )}
            </Show>
            {props.favorite}
          </>
        }
      />
      <Show when={platform()}>
        <Tabs<"overview" | "setup">
          tabs={["overview", "setup"]}
          labels={{
            overview: "Overview",
            setup: (
              <span class="inline-flex items-center gap-1.5">
                Setup
                <Show when={warning()}>
                  {(message) => (
                    <span role="img" aria-label={message()} title={message()} class="text-accent">
                      <Alert size={16} aria-hidden="true" />
                    </span>
                  )}
                </Show>
              </span>
            ),
          }}
          current={setup() ? "setup" : "overview"}
          onChange={(tab) => address.set({ tab: tab === "setup" ? tab : undefined })}
        />
      </Show>
      <div class={[COLUMN, "space-y-5", !platform() && "mt-5 border-t border-line pt-4"]}>
        {props.children}
        <Show when={setup()}>
          {(system) => (
            <GameSetup
              warning={warning()}
              system={system()}
              game={props.game}
              firmware={props.firmware}
            />
          )}
        </Show>
        <Show when={!setup()}>
          <Show when={props.game.description ?? extra().summary ?? extra().aiDescription}>
            {(description) => <p class={PROSE}>{description()}</p>}
          </Show>
          <Show when={!props.game.description && !extra().summary && extra().aiDescription}>
            <p class="text-xs text-muted">AI-generated description from Hasheous</p>
          </Show>
          <Show when={extra().problem}>
            {(message) => (
              <p role="status" class="text-sm text-muted">
                {message()}
              </p>
            )}
          </Show>
          <Show when={facts().length}>
            <dl>
              <For each={facts()}>{(row) => <Fact label={row[0]} value={row[1]} />}</For>
            </dl>
          </Show>
          <Show when={pictures().length}>
            <div
              role="region"
              aria-label="Screenshots"
              class="flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-2 [scrollbar-color:#ffffff22_transparent] [scrollbar-width:thin]"
            >
              <For each={pictures()}>
                {(src, index) => (
                  <button
                    type="button"
                    class="shrink-0 snap-start overflow-hidden rounded-card bg-black hover:ring-2 hover:ring-accent"
                    onClick={() => setZoom(index())}
                  >
                    <img
                      src={src}
                      class="h-[94px] max-w-[175px] object-contain [image-rendering:pixelated]"
                      alt={"Screenshot " + (index() + 1)}
                      loading="lazy"
                    />
                  </button>
                )}
              </For>
            </div>
          </Show>
        </Show>
      </div>
      <Show when={zoom() !== undefined}>
        <Lightbox images={pictures()} start={zoom() ?? 0} onClose={() => setZoom(undefined)} />
      </Show>
    </TitleFrame>
  );
}
