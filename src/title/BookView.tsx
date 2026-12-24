// A book page below the back button.
import { createEffect, createSignal, lazy, Loading } from "solid-js";
import { createFetch } from "../lib/fetching";
import { joinInfo } from "../lib/text";
import type { Book } from "../media";
import { bookDetails, largeCover, otherEditionIds } from "../sources/openlibrary";
import { BOOK_TAB_LABEL, BookTabContent, bookTabs } from "./BookTabs";
import { Backdrop, COLUMN, Hero, Tabs, useTitleAddress } from "./parts";
import { WatchMenu } from "./WatchMenu";

import type { LocalBook } from "../browse/localLibrary";

const LocalBookView = lazy(() => import("./LocalBookView"));
function isLocalBook(book: Book): book is LocalBook {
  return book.id.startsWith("local-") && "filename" in book;
}

export default function BookView(props: { book: Book }) {
  if (isLocalBook(props.book)) return <LocalBookView book={props.book} />;
  const address = useTitleAddress();
  // Keep the menu mounted while optional edition links arrive.
  const [ids, setIds] = createSignal<Pick<Book, "gutenbergId" | "standardEbooksId">>({});
  createEffect(
    () => props.book,
    (book) => {
      if (book.id.startsWith("manga-")) {
        setIds({});
        return;
      }
      const controller = new AbortController();
      setIds({});
      void otherEditionIds(book, controller.signal).then((found) => {
        if (!controller.signal.aborted) setIds(found);
      });
      return () => controller.abort();
    },
  );
  const details = createFetch(async (signal) => {
    const id = props.book.id;
    return id.startsWith("manga-")
      ? (await import("../sources/anilist")).mangaDetails(id, signal)
      : bookDetails(id, signal);
  });
  const tabs = () => bookTabs(props.book);
  const tab = () => tabs().find((t) => t === address.tab()) ?? "overview";
  return (
    <>
      <Hero
        item={props.book}
        backdrop={<Backdrop poster={largeCover(props.book.art)} />}
        info={
          <Loading fallback={props.book.year}>
            {joinInfo(props.book.year, details().genres?.slice(0, 3).join(" / "))}
          </Loading>
        }
        actions={<WatchMenu item={props.book} ids={ids()} />}
      />
      <Tabs
        tabs={tabs()}
        labels={BOOK_TAB_LABEL}
        current={tab()}
        onChange={(t) => address.set({ tab: t === "overview" ? undefined : t })}
      />
      <div class={COLUMN}>
        <BookTabContent tab={tab()} book={props.book} details={details} />
      </div>
    </>
  );
}
