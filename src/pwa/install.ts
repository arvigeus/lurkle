// The browser's install offer, kept for the Install button in Settings. The event
// fires once, early, so this module loads with the app.
import { createSignal } from "solid-js";

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
const isInstallPrompt = (event: Event): event is InstallPrompt => "prompt" in event;

const [offer, setOffer] = createSignal<InstallPrompt>();
export const canInstall = () => !!offer();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    if (!isInstallPrompt(event)) return;
    // The browser shows its own install hint; Settings offers the button as well.
    setOffer(event);
  });
  window.addEventListener("appinstalled", () => setOffer(undefined));
}

/** Show the browser's install dialog. Resolves to whether the app was installed. */
export async function install(): Promise<boolean> {
  const event = offer();
  if (!event) return false;
  setOffer(undefined);
  await event.prompt();
  return (await event.userChoice).outcome === "accepted";
}
