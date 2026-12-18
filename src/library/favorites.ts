import { createMemo, createSignal } from "solid-js";
import { itemKey, type Item, type Saveable } from "../media";
import { save } from "../storage";

export type Favorites = ReturnType<typeof createFavorites>;

export function createFavorites(initial: Saveable[]) {
  const [all, setAll] = createSignal(initial);
  const keys = createMemo(() => new Set(all().map(itemKey)));

  /** Write first, so the list on screen never claims what storage lacks. */
  async function store(next: Saveable[]) {
    await save("favorites", next);
    setAll(next);
  }

  return {
    /** Newest first. */
    all,
    has: (item: Item) => keys().has(itemKey(item)),
    /** Add or remove an item. Resolves to whether it is now a favorite. */
    async toggle(item: Saveable): Promise<boolean> {
      const key = itemKey(item);
      const saved = keys().has(key);
      // Items are plain data from catalogs, which IndexedDB can store as they are.
      await store(saved ? all().filter((x) => itemKey(x) !== key) : [item, ...all()]);
      return !saved;
    },
    /** Replace the list without saving, after a backup was restored or storage cleared. */
    reset: (items: Saveable[]) => setAll(items),
  };
}
