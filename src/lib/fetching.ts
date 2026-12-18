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

/** Share one lazy request across child views for the lifetime of their owner. */
export function createSharedRequest<T>(load: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  let request: Promise<T> | undefined;
  return () =>
    (request ??= load(controller.signal).catch((error) => {
      request = undefined;
      throw error;
    }));
}
