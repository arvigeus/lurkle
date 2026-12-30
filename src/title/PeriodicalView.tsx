import { createSignal, For, Show, useContext } from "solid-js";
import { createFetch } from "../lib/fetching";
import { latestArt, loadIssues, type Issue } from "../sources/periodicals";
import { Section } from "../ui/Status";
import X from "@lucide/solid/icons/x";
import { AppContext } from "../app/context";
import type { Book } from "../media";
import { joinInfo } from "../lib/text";
import { WatchMenu } from "./WatchMenu";
import { Backdrop, COLUMN, Hero, Tabs, useTitleAddress } from "./parts";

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
  const address = useTitleAddress();
  const showIssues = () => address.tab() !== "overview";
  function open(i: number) {
    setIndex(i);
    setReading(true);
    dialog.showModal();
  }
  return (
    <Show when={issue()}>
      <Hero
        item={props.book}
        info={joinInfo(
          props.book.author,
          props.issues.length + (props.issues.length === 1 ? " issue" : " issues"),
        )}
        backdrop={<Backdrop poster={[latestArt(props.issues), props.book.art]} />}
        actions={
          <WatchMenu
            item={props.book}
            ids={{}}
            browse={{ label: "Browse issues", run: () => address.set({ tab: "issues" }) }}
            read={issue().pdf ? () => open(index()) : undefined}
            issue={issue()}
          />
        }
      />
      <Tabs
        tabs={["overview", "issues"]}
        labels={{ overview: "Overview", issues: "Issues" }}
        current={showIssues() ? "issues" : "overview"}
        onChange={(tab) => address.set({ tab })}
      />
      <div class={COLUMN}>
        <Show
          when={showIssues()}
          fallback={
            <a class="text-accent" href={props.book.link} target="_blank" rel="noopener noreferrer">
              {props.book.name} on {props.book.author} ↗
            </a>
          }
        >
          <ul class="divide-y divide-line">
            <For each={props.issues}>
              {(item, i) => (
                <li class="flex items-center gap-3 py-2">
                  <Show when={item.art}>
                    {(art) => (
                      <img
                        src={art()}
                        alt=""
                        loading="lazy"
                        referrerpolicy="no-referrer"
                        class="h-20 w-14 rounded object-contain"
                      />
                    )}
                  </Show>
                  <div class="min-w-0 flex-1">
                    <Show when={item.pdf} fallback={<span>{item.name}</span>}>
                      <button
                        class="block w-full py-2 text-left font-semibold hover:text-accent"
                        onClick={() => open(i())}
                      >
                        {item.name} <span class="text-sm text-accent">Read</span>
                      </button>
                    </Show>
                    <a
                      class="text-sm text-muted hover:text-accent"
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Original issue ↗
                    </a>
                  </div>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </div>
      <dialog
        ref={dialog}
        class="m-auto h-dvh max-h-none w-full max-w-none bg-deep text-fg open:flex open:flex-col"
        aria-label={props.book.name}
        onClose={() => setReading(false)}
      >
        <div class="flex items-center gap-2 bg-panel p-2">
          <span class="truncate">{issue().name}</span>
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
