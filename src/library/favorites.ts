import { createMemo, createSignal } from "solid-js";
import { itemKey, type Item, type Saveable } from "../media";
import { save } from "../storage";

export type Favorites = ReturnType<typeof createFavorites>;

export function createFavorites(initial: Saveable[], subscribed: () => Saveable[] = () => []) {
  const [own, setAll] = createSignal(initial);
  const local = createMemo(() => new Set(own().map(itemKey)));
  const merged = createMemo(() => {
    const items = new Map(own().map((x) => [itemKey(x), x]));
    for (const item of subscribed()) if (!items.has(itemKey(item))) items.set(itemKey(item), item);
    return items;
  });
  const all = createMemo(() => Array.from(merged().values()));
  const remote = (item: Item) => !local().has(itemKey(item)) && merged().has(itemKey(item));

  /** Write first, so the list on screen never claims what storage lacks. */
  async function store(next: Saveable[]) {
    await save("favorites", next);
    setAll(next);
  }

  return {
    /** Newest first. */
    all,
    own,
    remote,
    has: (item: Item) => merged().has(itemKey(item)),
    /** Add or remove an item. Resolves to whether it is now a favorite. */
    async toggle(item: Saveable): Promise<boolean> {
      const key = itemKey(item);
      if (remote(item)) throw new Error("Subscribed favorite");
      const saved = local().has(key);
      // Items are plain data from catalogs, which IndexedDB can store as they are.
      await store(saved ? own().filter((x) => itemKey(x) !== key) : [item, ...own()]);
      return !saved;
    },
    async update(item: Saveable) {
      const key = itemKey(item);
      if (!local().has(key)) throw new Error("Missing favorite");
      await store(own().map((x) => (itemKey(x) === key ? item : x)));
    },
    /** Replace the list without saving, after a backup was restored or storage cleared. */
    reset: (items: Saveable[]) => setAll(items),
  };
}
