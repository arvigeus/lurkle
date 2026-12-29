import { For, Show, untrack, useContext } from "solid-js";
import CloudRain from "@lucide/solid/icons/cloud-rain";
import Waves from "@lucide/solid/icons/waves-horizontal";
import Wind from "@lucide/solid/icons/wind";
import Flame from "@lucide/solid/icons/flame";
import AudioLines from "@lucide/solid/icons/audio-lines";
import Radio from "@lucide/solid/icons/radio";
import CloudLightning from "@lucide/solid/icons/cloud-lightning";
import Coffee from "@lucide/solid/icons/coffee";
import Fan from "@lucide/solid/icons/fan";
import TrainFront from "@lucide/solid/icons/train-front";
import Bars from "@lucide/solid/icons/chart-no-axes-column";
import Play from "@lucide/solid/icons/play";
import { AppContext } from "../app/context";
import { itemKey, recordingKey, type Recording, type Mix } from "../media";
import { createAmbient, layers } from "../playback/ambient";
import { FavoriteButton } from "../ui/FavoriteButton";

import { presets, credit } from "../lib/recording";
import { clock } from "../lib/text";
import { commons, freesound } from "../sources/recordings";
import { createFeed } from "../browse/feed";
import { FeedFooter } from "../browse/FeedFooter";

const icons = [
  CloudRain,
  Waves,
  Wind,
  Flame,
  AudioLines,
  Radio,
  Bars,
  Fan,
  TrainFront,
  CloudLightning,
  Coffee,
];
const row =
  "flex min-w-0 items-center gap-3.5 rounded-lg border border-transparent px-3.5 py-[11px] hover:border-accent hover:bg-white/2 has-focus-visible:border-accent max-md:gap-2 max-md:px-1";
const button =
  "flex min-w-0 flex-1 items-center gap-3.5 text-left aria-pressed:text-accent max-md:gap-2";
const empty = layers.map(() => 0);
export default function Ambient(props: { favorites: boolean; query: string }) {
  const app = useContext(AppContext);
  const current = () => {
    const now = app.player.now();
    return now?.kind === "ambient" ? now : undefined;
  };
  const levels = () => current()?.mix.levels ?? empty;
  const normalize = (text: string) => text.normalize("NFD").replaceAll(/\p{M}/gu, "").toLowerCase();
  const matches = (name: string) => normalize(name).includes(normalize(props.query.trim()));
  const saved = () =>
    app.favorites.all().filter((x): x is Mix => x.kind === "mix" && matches(x.name));
  async function play(mix: Mix, resume = false) {
    try {
      const paused = current() && !app.player.playing();
      await app.player.playMix(mix, current()?.engine ?? newEngine());
      if (resume && paused) await app.player.toggleMix();
    } catch {
      app.player.stop();
      app.notify("Couldn’t start ambient audio in this browser.");
    }
  }

  function newEngine() {
    const engine = createAmbient((layer) => {
      if (current()?.engine !== engine) return;
      adjust(layer, 0);
      app.notify(
        "Couldn’t play " + (typeof layer === "number" ? layers[layer][0] : layer.name) + ".",
      );
    });
    return engine;
  }
  const online = () => current()?.mix.online ?? [];
  function adjust(layer: number | Recording, value: number) {
    const next = typeof layer === "number" ? levels().with(layer, value) : levels();
    const clips = [...online()];
    if (typeof layer !== "number") {
      const index = clips.findIndex((x) => recordingKey(x) === recordingKey(layer));
      if (index < 0 && value) clips.push({ ...layer, level: value });
      else if (index >= 0) {
        if (value) clips[index] = { ...layer, level: value };
        else clips.splice(index, 1);
      }
    }
    if (!next.some(Boolean) && !clips.length) {
      if (current()) app.player.stop();
      return;
    }
    void play({
      kind: "mix",
      space: "radio",
      levels: next,
      ...(clips.length ? { online: clips } : {}),
      name: [
        ...layers.flatMap(([name], i) => (next[i] ? [name] : [])),
        ...clips.map((x) => x.name),
      ].join(" + "),
    });
  }
  function Layer(props: { layer: number | Recording }) {
    const layer = untrack(() => props.layer);
    const index = typeof layer === "number" ? layer : undefined;
    const clip = typeof layer === "number" ? presets[layer] : layer;
    const Icon = index === undefined ? AudioLines : icons[index];
    const name = typeof layer === "number" ? layers[layer][0] : layer.name;
    const level = () =>
      typeof layer === "number"
        ? levels()[layer]
        : (online().find((x) => recordingKey(x) === recordingKey(layer))?.level ?? 0);
    return (
      <li class={row}>
        <div class="relative flex min-w-0 flex-1 items-center gap-3.5 max-md:gap-2 has-aria-pressed:text-accent">
          <span class="grid h-[54px] w-16 shrink-0 place-items-center rounded-[5px] bg-panel max-md:size-11">
            <Icon size={24} />
          </span>
          <div class="min-w-0">
            <button
              type="button"
              class="block w-full truncate text-left text-[17px] font-semibold after:absolute after:inset-0 aria-pressed:text-accent max-md:text-[15px]"
              aria-pressed={level() ? "true" : "false"}
              aria-label={name}
              onClick={() => adjust(layer, level() ? 0 : 50)}
            >
              {name}
            </button>
            <small class="block truncate text-sm text-muted max-md:text-[13px]">
              <Show when={clip} fallback={layers[index ?? 0][1]}>
                {(sound) => (
                  <a
                    href={credit(sound())}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="relative hover:text-accent hover:underline"
                    title={
                      (sound().source === "commons" ? "Wikimedia Commons" : "Freesound") +
                      " · " +
                      sound().artist +
                      " · " +
                      sound().license
                    }
                  >
                    {sound().artist} · {sound().license} · {clock(sound().duration)}
                  </a>
                )}
              </Show>
            </small>
          </div>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          value={level()}
          aria-label={name + " volume"}
          class="seek w-[clamp(225px,22vw,285px)] cursor-pointer py-5 max-md:w-[30vw]"
          style={{ "--played": level() + "%" }}
          onInput={(event) => adjust(layer, event.currentTarget.valueAsNumber)}
        />
        <span class="w-14 text-right text-sm text-muted tabular-nums max-md:w-10">{level()}%</span>
      </li>
    );
  }
  function Results(props: { label: string; load: (signal: AbortSignal) => Promise<Recording[]> }) {
    const feed = createFeed<Recording>(async (_, signal) => ({ items: await props.load(signal) }), {
      key: recordingKey,
    });
    return (
      <section>
        <h3 class="px-3.5 pt-4 text-sm font-semibold text-muted">{props.label}</h3>
        <ul>
          <For each={feed.items()}>{(clip) => <Layer layer={clip} />}</For>
        </ul>
        <FeedFooter feed={feed} loading="Searching…" empty="No matching recordings." />
      </section>
    );
  }
  return (
    <Show
      when={!props.favorites}
      fallback={
        <ul>
          <For
            each={saved()}
            fallback={
              <p class="py-10 text-center text-muted">
                {props.query ? "No matching mixes." : "Star a mix to save its sounds and levels."}
              </p>
            }
          >
            {(mix) => (
              <li class={row}>
                <button
                  type="button"
                  class={button}
                  aria-pressed={
                    current() && itemKey(current()!.mix) === itemKey(mix) ? "true" : "false"
                  }
                  onClick={() => void play(mix, true)}
                >
                  <Play size={17} />
                  <span class="min-w-0">
                    <span class="block truncate font-semibold">{mix.name}</span>
                    <small class="block truncate text-muted">
                      {mix.levels
                        .flatMap((value, index) =>
                          value ? [layers[index][0] + " " + value + "%"] : [],
                        )
                        .concat((mix.online ?? []).map((x) => x.name + " " + x.level + "%"))
                        .join(" · ")}
                    </small>
                  </span>
                </button>
                <FavoriteButton item={mix} />
              </li>
            )}
          </For>
        </ul>
      }
    >
      <div class="flex min-h-14 items-center gap-2 px-3.5 max-md:px-1">
        <Show
          when={current()}
          fallback={
            <p class="text-sm text-muted">
              Choose sounds to layer them or search for more recordings.
            </p>
          }
        >
          {(active) => (
            <>
              <span class="min-w-0 flex-1 truncate text-sm text-muted">{active().mix.name}</span>
              <FavoriteButton item={active().mix} />
            </>
          )}
        </Show>
      </div>
      <ul>
        <For each={layers}>
          {([name, detail], index) => (
            <Show when={matches(name + " " + detail)}>
              <Layer layer={index()} />
            </Show>
          )}
        </For>
        <Show when={!props.query.trim()}>
          <For each={online()} keyed={recordingKey}>
            {(clip) => <Layer layer={clip()} />}
          </For>
        </Show>
      </ul>
      <Show when={props.query.trim()} keyed>
        {(query) => (
          <>
            <Show
              when={app.settings.keys().freesound}
              keyed
              fallback={
                <p class="px-3.5 py-3 text-sm text-muted">
                  Add a Freesound API key in{" "}
                  <button class="text-accent hover:underline" onClick={() => app.openSettings()}>
                    Settings
                  </button>{" "}
                  to search Freesound too.
                </p>
              }
            >
              {(key) => (
                <Results label="Freesound" load={(signal) => freesound(query, key, signal)} />
              )}
            </Show>
            <Results label="Wikimedia Commons" load={(signal) => commons(query, signal)} />
          </>
        )}
      </Show>
    </Show>
  );
}
