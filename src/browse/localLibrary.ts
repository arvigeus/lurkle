import { createSignal } from "solid-js";
import { createStore, delMany, get, getMany, keys, set, setMany } from "idb-keyval";
import type { Book } from "../media";

export interface LocalBook extends Book {
  filename: string;
  description?: string;
}

const shelf = createStore("lurkle-books", "books");
const [localBooks, setLocalBooks] = createSignal<LocalBook[]>([]);
export { localBooks };

export async function inspectBook(file: File) {
  const book: LocalBook = {
    kind: "book",
    space: "books",
    id: "local-" + crypto.randomUUID(),
    filename: file.name,
    name: file.name.replace(/\.[^.]+$/, "").trim() || file.name,
  };
  if (/\.pdf$/i.test(file.name) && (await file.slice(0, 5).text()) === "%PDF-") return book;
  if (file.size > 32 * 1024 * 1024) throw new Error("Too large");
  if (/\.epub$/i.test(file.name)) {
    const { readEpub } = await import("./epub");
    const { text, ...metadata } = await readEpub(file);
    if (text.trim()) return { ...book, ...metadata, name: metadata.name || book.name };
  } else if (/\.txt$/i.test(file.name) && (await file.text()).trim()) return book;
  throw new Error("No readable text");
}

// String keys hold the original files. Array keys keep the lightweight catalog separate.
let loading: Promise<LocalBook[]> | undefined;
export function loadBooks() {
  loading ??= loadIndex().finally(() => {
    loading = undefined;
  });
  return loading;
}

async function loadIndex() {
  const allKeys: IDBValidKey[] = await keys(shelf);
  const names = allKeys.filter((key): key is string => typeof key === "string");
  const entries = await getMany<LocalBook>(
    names.map((name) => [name]),
    shelf,
  );
  const books: LocalBook[] = [];
  for (const [index, filename] of names.entries()) {
    let book = entries[index];
    if (!book) {
      // Files saved before the catalog existed need indexing only once.
      const file = await get<File>(filename, shelf);
      if (!file) continue;
      try {
        book = await inspectBook(file);
      } catch {
        continue;
      }
      await set([filename], book, shelf);
    }
    books.push(book);
  }
  setLocalBooks(books);
  return books;
}

export async function saveBook(book: LocalBook, file: File) {
  await setMany(
    [
      [book.filename, file],
      [[book.filename], book],
    ],
    shelf,
  );
  setLocalBooks((books: LocalBook[]) => [
    book,
    ...books.filter((entry) => entry.filename !== book.filename),
  ]);
}

export async function removeBook(book: LocalBook) {
  await delMany([book.filename, [book.filename]], shelf);
  setLocalBooks((books: LocalBook[]) => books.filter((entry) => entry.id !== book.id));
}

export function bookFile(book: LocalBook) {
  return get<File>(book.filename, shelf);
}
