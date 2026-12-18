import { createMemo, onCleanup } from "solid-js";

/**
 * An async memo whose request is cancelled when its inputs change or its owner
 * goes away. Read the inputs synchronously in `load`, before its first await.
 */
export function createFetch<T>(load: (signal: AbortSignal) => Promise<T>) {
  return createMemo(() => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    return load(controller.signal);
  });
}
