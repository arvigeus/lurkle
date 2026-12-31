import { onCleanup, createSignal, Show, useContext } from "solid-js";
import { createFetch } from "../lib/fetching";
import { latestArt, loadIssues, type Issue } from "../sources/periodicals";
import { Section } from "../ui/Status";
import { ReadingRow, ReaderHeader, ProviderSearch } from "./ReadingParts";
import { openExternal } from "../lib/url";
import { TabPending } from "../ui/Status";
import { AppContext } from "../app/context";
import type { Book } from "../media";
import { joinInfo } from "../lib/text";
import { useReadingSelection } from "./readingSelection";
import { ReadingList } from "./Discovery";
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
  const provider = useReadingSelection(
    () => props.book,
    () => "issues",
  );
  function open(i: number) {
    if (!props.issues[i].pdf) return openExternal(props.issues[i].url);
    // iOS embeds can show only the cover. Top-level navigation also works
    // when resuming a bookmark asynchronously, outside a popup gesture.
    if (
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    )
      return location.assign(props.issues[i].pdf);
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
            read={provider.resume.start}
            builtin={provider.builtin()}
            selected={provider.selected()}
            onSelect={provider.select}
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
          <ProviderSearch provider={provider.selected()} open={provider.open} />
          <ReadingList
            book={props.book}
            rows={props.issues}
            resume={provider.resume}
            openOriginal={(item) =>
              provider.open(item.name, () => open(props.issues.indexOf(item)))
            }
            openArchive={provider.open}
            search={provider.search}
            searchName={provider.searchName()}
          >
            {(item, activate, chosen) => (
              <ReadingRow
                chosen={chosen()}
                name={item.name}
                description={item.description}
                art={item.art}
                open={activate}
              />
            )}
          </ReadingList>
        </Show>
      </div>
      <dialog
        ref={dialog}
        class="m-auto h-dvh max-h-none w-full max-w-none bg-deep text-fg open:flex open:flex-col"
        aria-label={props.book.name}
        onClose={() => setReading(false)}
      >
        <ReaderHeader
          name={props.book.name}
          part={issue().name}
          url={issue().url}
          close={() => dialog.close()}
        />
        <Show when={reading() && issue().pdf} keyed>
          {(pdf) => (
            <IssueFrame
              original={issue().url}
              pdf={pdf}
              title={props.book.name + " · " + issue().name}
            />
          )}
        </Show>
      </dialog>
    </Show>
  );
}

function IssueFrame(props: { original: string; pdf: string; title: string }) {
  const [loaded, setLoaded] = createSignal(false);
  const [slow, setSlow] = createSignal(false);
  const timeout = setTimeout(() => setSlow(true), 12000);
  onCleanup(() => clearTimeout(timeout));
  return (
    <div class="relative min-h-0 flex-1">
      <iframe
        src={props.pdf}
        referrerpolicy="no-referrer"
        title={props.title}
        class="size-full"
        onLoad={() => {
          clearTimeout(timeout);
          setLoaded(true);
        }}
      />
      <Show when={!loaded()}>
        <div class="absolute inset-0 grid place-items-center bg-deep">
          <div class="grid justify-items-center gap-2">
            <TabPending label="issue" />
            <Show when={slow()}>
              <a href={props.original} class="btn" target="_blank" rel="noopener noreferrer">
                Open original issue ↗
              </a>
            </Show>
          </div>
        </div>
      </Show>
    </div>
  );
}
