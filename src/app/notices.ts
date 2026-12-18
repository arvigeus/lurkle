// Short messages at the bottom of the screen.
import { createSignal } from "solid-js";

export interface Notice {
  id: number;
  message: string;
  /** A notice with an action stays until it is used or dismissed. */
  action?: { label: string; run: () => void };
}

const LIFETIME = 4500;

export type Notices = ReturnType<typeof createNotices>;

export function createNotices() {
  const [list, setList] = createSignal<Notice[]>([]);
  let next = 0;
  const dismiss = (id: number) => setList((all) => all.filter((notice) => notice.id !== id));
  return {
    list,
    dismiss,
    notify(message: string, action?: Notice["action"]) {
      const id = ++next;
      setList((all) => [
        ...all.filter((notice) => notice.message !== message),
        { id, message, action },
      ]);
      if (!action) setTimeout(() => dismiss(id), LIFETIME);
    },
  };
}
