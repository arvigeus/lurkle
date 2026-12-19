/** A cross-origin player can't report playback, so use its visible lifetime. */
export function keepScreenAwake(report: (active: boolean) => void) {
  let lock: WakeLockSentinel | undefined;
  let disposed = false;
  let pending = false;
  async function update() {
    if (disposed || document.hidden) {
      const previous = lock;
      lock = undefined;
      if (previous) await previous.release().catch(() => {});
      return;
    }
    if (pending || lock || !navigator.wakeLock) return;
    pending = true;
    try {
      const acquired = await navigator.wakeLock.request("screen");
      if (disposed || document.hidden) {
        await acquired.release();
        return;
      }
      if (acquired.released) return;
      lock = acquired;
      report(true);
      acquired.addEventListener(
        "release",
        () => {
          if (lock !== acquired) return;
          lock = undefined;
          report(false);
        },
        { once: true },
      );
    } catch {
      // Low power mode and browser policy can deny a request. Playback still works.
      if (!disposed) report(false);
    } finally {
      pending = false;
    }
  }
  const visibility = () => {
    if (document.hidden) report(false);
    void update();
  };
  document.addEventListener("visibilitychange", visibility);
  void update();
  return () => {
    disposed = true;
    document.removeEventListener("visibilitychange", visibility);
    void update();
  };
}
