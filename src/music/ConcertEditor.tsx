import { formText } from "../lib/text";
import { createSignal, Show, useContext } from "solid-js";
import { AppContext } from "../app/context";
import { describeError } from "../lib/http";
import type { Concert } from "../media";
import { Dialog } from "../ui/Dialog";
import { parseParts } from "./concert";

export function ConcertEditor(props: { show?: Concert; close: () => void; saved: () => void }) {
  const app = useContext(AppContext);
  const [error, setError] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  async function submit(form: HTMLFormElement) {
    const data = new FormData(form);
    const name = formText(data, "name").trim();
    if (!name) return setError("Enter a concert title.");
    setBusy(true);
    try {
      const concert: Concert = {
        kind: "concert",
        space: "music",
        id: props.show?.id ?? "local-" + crypto.randomUUID(),
        name,
        artist: formText(data, "artist").trim(),
        parts: parseParts(formText(data, "links")),
      };
      if (props.show) await app.favorites.update(concert);
      else await app.favorites.toggle(concert);
      props.saved();
    } catch (e) {
      setError(describeError(e, "Couldn’t save this concert."));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!props.show || !confirm("Delete “" + props.show.name + "” and its saved links?")) return;
    setBusy(true);
    try {
      await app.favorites.toggle(props.show);
      props.close();
    } catch {
      setError("Couldn’t delete this concert.");
      setBusy(false);
    }
  }
  return (
    <Dialog title={props.show ? "Edit concert" : "Add concert"} onClose={props.close}>
      <form
        class="mt-5 grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(e.currentTarget);
        }}
      >
        <label class="grid gap-1.5">
          Concert title
          <input
            required
            name="name"
            class="field"
            placeholder="Venue or tour, date"
            value={props.show?.name ?? ""}
          />
        </label>
        <label class="grid gap-1.5">
          Artist (optional)
          <input name="artist" class="field" value={props.show?.artist ?? ""} />
        </label>
        <label class="grid gap-1.5">
          Recording links
          <textarea
            name="links"
            required
            rows={5}
            class="field h-auto resize-y py-3"
            placeholder={"https://…\nEncore | https://…"}
            value={
              props.show?.parts.map((p) => (p.name ? p.name + " | " : "") + p.url).join("\n") ?? ""
            }
          />
        </label>
        <p class="text-sm text-muted">
          Paste one HTTPS link per line in playback order. YouTube videos and direct media play in
          sequence. Other sites open in a separate player or tab.
        </p>
        <Show when={error()}>
          <p role="alert" class="text-accent">
            {error()}
          </p>
        </Show>
        <div class="flex items-center justify-end gap-3">
          <Show when={props.show}>
            <button
              type="button"
              class="btn mr-auto"
              disabled={busy()}
              onClick={() => void remove()}
            >
              Delete
            </button>
          </Show>
          <button type="button" class="btn" onClick={props.close}>
            Cancel
          </button>
          <button class="btn btn-primary" disabled={busy()} type="submit">
            Save
          </button>
        </div>
      </form>
    </Dialog>
  );
}
