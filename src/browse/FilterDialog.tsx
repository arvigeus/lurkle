import {
  createMemo,
  createSignal,
  createUniqueId,
  For,
  Loading,
  Match,
  onCleanup,
  Show,
  Switch,
} from "solid-js";
import { describeError } from "../lib/http";
import { formText } from "../lib/text";
import type { Filters } from "../sources/types";
import { Dialog } from "../ui/Dialog";
import { RANGES, type Field, type Option } from "./fields";

/** Filters as a form. Nothing changes until Apply. */
export default function FilterDialog(props: {
  fields: Field[];
  values: Filters;
  onApply: (values: Record<string, string | undefined>) => void;
  onClose: () => void;
}) {
  let form!: HTMLFormElement;
  const [problem, setProblem] = createSignal("");

  function apply(event: SubmitEvent) {
    event.preventDefault();
    const data = new FormData(form);
    const values: Record<string, string | undefined> = {};
    for (const field of props.fields) {
      const value = formText(data, field.key).trim();
      values[field.key] = value || undefined;
    }
    for (const [from, to, message] of RANGES) {
      const low = values[from];
      const high = values[to];
      if (low && high && Number(high) < Number(low)) return setProblem(message);
    }
    props.onApply(values);
    form.closest("dialog")?.close();
  }

  return (
    <Dialog title="Filters" onClose={props.onClose}>
      <form ref={form} onSubmit={apply} onInput={() => setProblem("")} class="grid gap-4">
        <div class="my-1 grid grid-cols-2 gap-3 *:last:odd:col-span-full">
          <For each={props.fields}>
            {(field) => (
              <label
                class={
                  field.type === "toggle"
                    ? "col-span-full flex cursor-pointer items-center justify-between gap-3 py-1 text-sm"
                    : "grid min-w-0 gap-1.5 text-sm text-[#babcc4]"
                }
              >
                {field.label}
                <FieldInput field={field} value={props.values[field.key] ?? ""} />
              </label>
            )}
          </For>
        </div>
        <Show when={problem()}>
          <p role="alert" class="text-danger">
            {problem()}
          </p>
        </Show>
        <div class="flex justify-between gap-2">
          <button
            type="button"
            class="btn bg-transparent font-medium text-[#c4c4cc]"
            onClick={() => form.reset()}
          >
            Reset
          </button>
          <button type="submit" class="btn btn-primary">
            Apply
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function FieldInput(props: { field: Field; value: string }) {
  return (
    <Switch>
      <Match when={props.field.type === "toggle"}>
        <input
          type="checkbox"
          role="switch"
          class="h-6 w-10 cursor-pointer appearance-none rounded-full bg-white/20 p-1 before:block before:size-4 before:rounded-full before:bg-white checked:bg-accent checked:before:translate-x-4 checked:before:bg-black"
          name={props.field.key}
          value="1"
          checked={props.value === "1"}
        />
      </Match>
      <Match when={props.field.type === "select" && props.field}>
        {(field) => <SelectInput field={field()} value={props.value} />}
      </Match>
      <Match when={props.field.type === "number" && props.field}>
        {(field) => (
          <input
            class="field"
            type="number"
            inputmode="decimal"
            name={field().key}
            min={field().min}
            max={field().max}
            step={field().step ?? 1}
            placeholder={field().label}
            value={props.value}
          />
        )}
      </Match>
      <Match when={props.field.type === "text" && props.field}>
        {(field) => (
          <input
            class="field"
            name={field().key}
            placeholder={field().placeholder}
            pattern={field().pattern}
            maxlength="80"
            value={props.value}
          />
        )}
      </Match>
      <Match when={props.field.type === "tags" && props.field}>
        {(field) => <TagInput field={field()} value={props.value} />}
      </Match>
    </Switch>
  );
}

/** Free text with suggestions that load in the background. */
function TagInput(props: { field: Extract<Field, { type: "tags" }>; value: string }) {
  const id = createUniqueId();
  const suggestions = createMemo(async () => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    // Typing works without them, so a failure only leaves the list empty.
    return props.field.suggestions(controller.signal).catch((): string[] => []);
  });
  return (
    <>
      <input
        class="field"
        name={props.field.key}
        list={id}
        maxlength="80"
        value={props.value}
        autocomplete="off"
      />
      <Loading fallback={null}>
        <datalist id={id}>
          <For each={suggestions().slice(0, 400)}>{(tag) => <option value={tag} />}</For>
        </datalist>
      </Loading>
    </>
  );
}

function SelectInput(props: { field: Extract<Field, { type: "select" }>; value: string }) {
  // Options that come from a catalog load when the dialog opens.
  const options = createMemo(async (): Promise<Option[] | Error> => {
    const source = props.field.options;
    if (Array.isArray(source)) return source;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    try {
      return await source(controller.signal);
    } catch (error) {
      return new Error(describeError(error, "Couldn’t load the choices."));
    }
  });
  const list = () => {
    const value = options();
    return value instanceof Error ? [] : value;
  };
  const groups = createMemo(() => {
    const grouped = new Map<string | undefined, Option[]>();
    for (const option of list()) {
      const rows = grouped.get(option.group);
      if (rows) rows.push(option);
      else grouped.set(option.group, [option]);
    }
    return [...grouped];
  });
  function choices(rows: Option[]) {
    return (
      <For each={rows}>
        {(option) => (
          <option value={option.value} selected={option.value === props.value}>
            {option.label}
          </option>
        )}
      </For>
    );
  }
  const failure = () => {
    const value = options();
    return value instanceof Error ? value.message : "";
  };
  return (
    <Loading
      fallback={
        <select class="field" disabled>
          <option>Loading…</option>
        </select>
      }
    >
      <select class="field" name={props.field.key}>
        <option value="">{props.field.any}</option>
        <For each={groups()}>
          {([name, rows]) =>
            name ? <optgroup label={name}>{choices(rows)}</optgroup> : choices(rows)
          }
        </For>
        {/* A value the address names but the list doesn't offer stays selectable. */}
        <Show when={props.value && !list().some((option) => option.value === props.value)}>
          <option value={props.value} selected>
            {props.value}
          </option>
        </Show>
      </select>
      <Show when={failure()}>
        <small class="text-danger">{failure()}</small>
      </Show>
    </Loading>
  );
}
