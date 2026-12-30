import { useNavigate } from "@solidjs/router";
import { createSignal, Show } from "solid-js";
import { formText } from "../lib/text";
import { itemPath } from "../media";
import { Dialog } from "../ui/Dialog";
import { inspectBook, loadBooks, saveBook, type LocalBook } from "./localLibrary";

export default function LocalBooks(props: { onClose: () => void; search: string }) {
  const navigate = useNavigate();
  const [draft, setDraft] = createSignal<{ book: LocalBook; file: File }>();
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");

  async function choose(file: File) {
    setBusy(true);
    setDraft(undefined);
    setError("");
    try {
      setDraft({ book: await inspectBook(file), file });
    } catch {
      setError("Choose a PDF, or a DRM-free text EPUB or TXT up to 32 MB.");
    } finally {
      setBusy(false);
    }
  }

  async function save(form: HTMLFormElement) {
    const entry = draft();
    if (!entry || busy()) return;
    const data = new FormData(form);
    const name = formText(data, "title").trim();
    const author = formText(data, "author").trim();
    if (!name) return setError("Enter a title.");
    setBusy(true);
    try {
      const existing = (await loadBooks()).find((item) => item.filename === entry.file.name);
      if (existing)
        return setError("This filename is already in Books. Remove it first or rename the file.");
      const book = { ...entry.book, name, author: author || undefined };
      await saveBook(book, entry.file);
      navigate(itemPath(book) + props.search, { state: JSON.stringify({ item: book }) });
      props.onClose();
    } catch {
      setError("Could not save this book. Check browser storage and available space.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title="Add book" onClose={props.onClose}>
      <form
        class="mt-4 grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save(event.currentTarget);
        }}
      >
        <p class="text-sm text-muted">PDF, EPUB (text only) or TXT. Books stay in this browser.</p>
        <input
          type="file"
          accept=".pdf,.epub,.txt"
          disabled={busy()}
          aria-label="Book file"
          class="w-full file:mr-3 file:rounded-lg file:bg-white/10 file:p-2"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) void choose(file);
          }}
        />
        <Show when={draft()} keyed>
          {({ book }) => (
            <>
              <label>
                Title
                <input
                  class="mt-1 w-full rounded-lg bg-white/10 p-3"
                  name="title"
                  required
                  value={book.name}
                />
              </label>
              <label>
                Author
                <input
                  class="mt-1 w-full rounded-lg bg-white/10 p-3"
                  name="author"
                  value={book.author ?? ""}
                />
              </label>
              <button class="btn btn-primary" disabled={busy()}>
                Add to Books
              </button>
            </>
          )}
        </Show>
        <Show when={busy()}>Please wait…</Show>
        <Show when={error()}>
          <p role="alert">{error()}</p>
        </Show>
      </form>
    </Dialog>
  );
}
