import { useLocation, useNavigate } from "@solidjs/router";
import { createSignal, onCleanup, Show, useContext } from "solid-js";
import { AppContext } from "../app/context";
import { listSearch } from "../browse/address";
import { bookFile, removeBook, type LocalBook } from "../browse/localLibrary";
import { joinInfo } from "../lib/text";
import { Dialog } from "../ui/Dialog";
import { COLUMN, Hero } from "./parts";

export default function LocalBookView(props: { book: LocalBook }) {
  const { favorites } = useContext(AppContext);
  const navigate = useNavigate();
  const location = useLocation();
  const [reading, setReading] = createSignal<Blob | string>();
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const book = props.book;

  async function read() {
    setBusy(true);
    setError("");
    try {
      const file = await bookFile(book);
      if (!file) throw new Error("Missing book");
      if (/\.pdf$/i.test(file.name)) setReading(file.slice(0, file.size, "application/pdf"));
      else if (/\.epub$/i.test(file.name)) {
        const { readEpub } = await import("../browse/epub");
        setReading((await readEpub(file)).text);
      } else setReading(await file.text());
    } catch {
      setError("Could not open this book. Check that the file is still saved in this browser.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Remove ${book.name} and its file from this browser?`)) return;
    setBusy(true);
    try {
      if (favorites.has(book)) await favorites.toggle(book);
      await removeBook(book);
      navigate("/books" + listSearch(location.search), { replace: true });
    } catch {
      setError("Could not remove this book.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Hero
        item={book}
        info={joinInfo(book.author, book.year, book.language, "On this device")}
        actions={
          <>
            <button class="btn btn-primary" disabled={busy()} onClick={() => void read()}>
              Read
            </button>
            <button class="btn" disabled={busy()} onClick={() => void remove()}>
              Remove
            </button>
          </>
        }
      />
      <div class={COLUMN}>
        <p class="my-4 text-sm text-muted">{book.filename}</p>
        <Show when={error()}>
          <p role="alert">{error()}</p>
        </Show>
        <p class="whitespace-pre-line">{book.description}</p>
      </div>
      <Show when={reading()} keyed>
        {(content) => (
          <Dialog
            title={book.name}
            class="w-[min(1000px,96vw)]"
            onClose={() => setReading(undefined)}
          >
            {typeof content === "string" ? (
              <article class="mx-auto mt-5 h-[72dvh] max-w-[68ch] overflow-auto font-serif text-lg leading-relaxed whitespace-pre-wrap wrap-anywhere">
                {content}
              </article>
            ) : (
              <Pdf file={content} title={book.name} />
            )}
          </Dialog>
        )}
      </Show>
    </>
  );
}

function Pdf(props: { file: Blob; title: string }) {
  const url = URL.createObjectURL(props.file);
  onCleanup(() => URL.revokeObjectURL(url));
  return (
    <>
      <a class="my-3 block text-accent" href={url} target="_blank" rel="noopener noreferrer">
        Open PDF in new tab
      </a>
      <iframe class="h-[65dvh] w-full" title={props.title} src={url} />
    </>
  );
}
