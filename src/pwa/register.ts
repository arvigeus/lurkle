// The service worker keeps the app shell available offline. A new version waits
// until the person chooses to reload, so a page never mixes two versions.
type Notify = (message: string, action?: { label: string; run: () => void }) => void;

export function registerServiceWorker(notify: Notify) {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const offer = (worker: ServiceWorker) =>
    notify("A new version of Lurkle is ready.", {
      label: "Reload",
      run: () => worker.postMessage("skipWaiting"),
    });
  // An existing worker took over after the waiting one was told to.
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener(
    "controllerchange",
    () => hadController && location.reload(),
  );
  navigator.serviceWorker
    .register("/sw.js", { scope: "/" })
    .then((registration) => {
      if (registration.waiting && hadController) offer(registration.waiting);
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) offer(worker);
        });
      });
    })
    .catch((error: unknown) => console.warn("Offline support is unavailable:", error));
}
