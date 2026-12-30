import { createSignal, For, Show, useContext } from "solid-js";
import { createFetch } from "../lib/fetching";
import { loadIssues, type Issue } from "../sources/periodicals";
import { Section } from "../ui/Status";
import X from "@lucide/solid/icons/x";
import { AppContext } from "../app/context";
import type { Book } from "../media";
import { joinInfo } from "../lib/text";
import { Hero } from "./parts";

export default function PeriodicalView(props: { book: Book }) {
  const { settings } = useContext(AppContext);
  const issues = createFetch(async (signal) => {
    const list = settings.providerList();
    const series = list?.periodicals?.find((row) => "subscription-" + row.id === props.book.id);
    if (!list || !series) throw new Error("This magazine is no longer in your subscription.");
    return loadIssues(series, list.url, signal);
  });
  return (
    <Section loading="Loading issues…">
      <Show when={issues()} keyed>
        {(rows) => <IssueReader book={props.book} issues={rows} />}
      </Show>
    </Section>
  );
}

function IssueReader(props: { book: Book; issues: Issue[] }) {
  const params = new URLSearchParams(location.search);
  const requested = Number(params.get("issue")) - 1;
  const first = props.issues.findIndex((item) => item.year >= Number(params.get("minYear")));
  const [index, setIndex] = createSignal(props.issues[requested] ? requested : Math.max(0, first));
  const issue = () => props.issues[index()];
  let dialog!: HTMLDialogElement;
  const [reading, setReading] = createSignal(false);
  function picker() {
    return (
      <select
        aria-label="Issue"
        class="field min-w-0 max-w-full sm:max-w-sm"
        onChange={(event) => setIndex(Number(event.currentTarget.value))}
      >
        <For each={props.issues}>
          {(item, i) => (
            <option value={i()} selected={issue() === item}>
              {item.name}
            </option>
          )}
        </For>
      </select>
    );
  }
  return (
    <Show when={issue()}>
      <Hero
        item={props.book}
        info={joinInfo(
          props.book.author,
          props.issues.length + (props.issues.length === 1 ? " issue" : " issues"),
        )}
        extra={<div class="mt-5">{picker()}</div>}
        actions={
          <>
            <Show when={issue().pdf}>
              <button
                class="btn btn-primary"
                onClick={() => {
                  setReading(true);
                  dialog.showModal();
                }}
              >
                Read
              </button>
            </Show>
            <a class="btn" href={issue().url} target="_blank" rel="noopener noreferrer">
              Original issue
            </a>
          </>
        }
      />
      <dialog
        ref={dialog}
        class="m-auto h-dvh max-h-none w-full max-w-none bg-deep text-fg open:flex open:flex-col"
        aria-label={props.book.name}
        onClose={() => setReading(false)}
      >
        <div class="flex items-center gap-2 bg-panel p-2">
          {picker()}
          <a
            class="ml-auto shrink-0 text-sm text-accent"
            href={issue().url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Original issue ↗
          </a>
          <button
            class="icon-btn shrink-0"
            aria-label="Close reader"
            onClick={() => dialog.close()}
          >
            <X size={20} />
          </button>
        </div>
        <Show
          when={reading() && issue().pdf}
          keyed
          fallback={<p class="p-4">Open the original issue to read it on the publisher’s site.</p>}
        >
          {(pdf) => (
            <iframe
              src={pdf}
              referrerpolicy="no-referrer"
              title={props.book.name + " · " + issue().name}
              class="min-h-0 w-full flex-1"
            />
          )}
        </Show>
      </dialog>
    </Show>
  );
}
