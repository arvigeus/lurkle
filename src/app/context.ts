// State that lives as long as the app and has consumers in every space.
import { createContext, createSignal } from "solid-js";
import { createFavorites } from "../library/favorites";
import { createLinks } from "../library/links";
import { createPlayer } from "../playback/player";
import type { ProviderSpace } from "../providers/provider";
import { createSettingsState } from "../settings/state";
import type { Space } from "../spaces";
import { EMPTY, save, type Stored } from "../storage";
import { createNotices } from "./notices";

export type App = ReturnType<typeof createApp>;
export const AppContext = createContext<App>();

/** What the Settings dialog opens with: nothing special, or a new provider for a space. */
export type SettingsRequest = { newProvider?: ProviderSpace };

export function createApp(data: Stored) {
  const settings = createSettingsState(data);
  const favorites = createFavorites(data.favorites, () => settings.providerList()?.favorites ?? []);
  const links = createLinks(data.links, () => settings.providerList()?.links ?? []);
  const notices = createNotices();
  const player = createPlayer(settings.providers, settings.settings);
  const [remembered, setRemembered] = createSignal(data.remembered);
  // Effects call remember(); a plain copy keeps their callbacks free of reactive reads.
  let rememberedNow = data.remembered;
  const [settingsRequest, setSettingsRequest] = createSignal<SettingsRequest>();

  return {
    settings,
    favorites,
    links,
    notices,
    player,
    notify: (message: string) => notices.notify(message),
    /** The last search address of each space, which its header link reopens. */
    remembered,
    remember(space: Space, search: string) {
      if ((rememberedNow[space] ?? "") === search) return;
      const next = { ...rememberedNow, [space]: search };
      rememberedNow = next;
      setRemembered(next);
      save("remembered", next).catch(() => {
        // Only a convenience: the address itself still holds the selection.
      });
    },
    settingsRequest,
    openSettings: (request: SettingsRequest = {}) => setSettingsRequest(request),
    closeSettings: () => setSettingsRequest(undefined),
    /** Show saved data that replaced everything, after a restore or Clear all. */
    replaceAll(next: Stored = EMPTY) {
      settings.reset(next);
      favorites.reset(next.favorites);
      links.reset(next.links);
      rememberedNow = next.remembered;
      setRemembered(next.remembered);
      player.stop();
    },
  };
}
