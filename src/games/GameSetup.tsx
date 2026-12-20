import type { Firmware } from "./firmware";
import { Show, createSignal } from "solid-js";
import type { Game } from "./catalog";
import { firmwareGuide, setupNote } from "./setup";
import type { System } from "./systems";

export function GameSetup(props: {
  warning?: string;
  system: System;
  game: Game;
  firmware: Firmware;
}) {
  const [error, setError] = createSignal("");
  return (
    <div class="space-y-5 text-sm leading-relaxed text-[#dadce0]">
      <div>
        <h2 class="mb-1 text-base font-semibold text-fg">Game file</h2>
        <Show when={props.game.file}>
          <p>{props.game.file?.name}</p>
        </Show>
        <p>{props.system.extensions.map((ext) => "." + ext).join(" · ")}</p>
        <Show when={setupNote(props.system.core)}>{(note) => <p class="mt-2">{note()}</p>}</Show>
      </div>
      <div>
        <h2 class="mb-1 text-base font-semibold text-fg">BIOS and firmware</h2>
        <Show when={props.warning}>
          {(message) => (
            <p role="status" class="mb-2 font-semibold text-accent">
              {message()}
            </p>
          )}
        </Show>
        <p>{firmwareGuide(props.system, props.game.file?.name)}</p>
        <p class="mt-2 text-muted">
          Keep the original filenames inside one ZIP. This browser uses it for every{" "}
          {props.system.name} game. Replacing or clearing it affects all of them.
        </p>
        <div class="mt-3 flex flex-wrap items-center gap-3">
          <label class="btn relative cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
            {props.firmware.state().file ? "Replace BIOS ZIP" : "Choose BIOS ZIP"}
            <input
              class="absolute inset-0 size-full cursor-pointer opacity-0"
              type="file"
              accept=".zip"
              disabled={props.firmware.state().pending}
              onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (!file) return;
                if (!file.size || !file.name.toLowerCase().endsWith(".zip")) {
                  setError("Choose a non-empty ZIP file.");
                  return;
                }
                setError("");
                void props.firmware.save(file);
              }}
            />
          </label>
          <Show when={props.firmware.state().file}>
            {(file) => (
              <>
                <span>{file().name}</span>
                <button
                  class="text-accent hover:underline"
                  disabled={props.firmware.state().pending}
                  onClick={() => {
                    setError("");
                    void props.firmware.save(undefined);
                  }}
                >
                  Clear
                </button>
              </>
            )}
          </Show>
        </div>
        <Show when={props.firmware.state().pending}>
          <p role="status">Updating BIOS…</p>
        </Show>
        <Show when={error()}>
          <p role="alert" class="mt-2 text-danger">
            {error()}
          </p>
        </Show>
      </div>
      <p class="border-t border-line pt-4 text-muted">
        Start this system online once to cache the emulator for offline play. BIOS files are
        excluded from backups. Clearing site data removes them.
      </p>
    </div>
  );
}
