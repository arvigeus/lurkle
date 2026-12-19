// Settings, keys and providers, as saved in this browser.
import { createMemo, createSignal } from "solid-js";
import { combineProviders, type Provider } from "../providers/provider";
import type { ProviderList } from "../providers/list";
import { save, saveAll } from "../storage";
import type { Settings } from "./services";

export type SettingsState = ReturnType<typeof createSettingsState>;

export function createSettingsState(initial: {
  settings: Settings;
  providers: Provider[];
  providerList: ProviderList | null;
}) {
  const [settings, setSettings] = createSignal(initial.settings);
  const [ownProviders, setOwnProviders] = createSignal(initial.providers);
  const [providerList, setProviderList] = createSignal(initial.providerList);
  const keys = createMemo(() => settings().keys);
  /** Own providers first, then the subscribed list's, without repeats. */
  const providers = createMemo(() =>
    combineProviders(ownProviders(), providerList()?.providers ?? []),
  );

  return {
    settings,
    keys,
    ownProviders,
    providerList,
    providers,
    /** Save the Settings dialog. */
    async save(next: {
      settings: Settings;
      providers: Provider[];
      providerList: ProviderList | null;
    }) {
      await saveAll(next);
      setSettings(next.settings);
      setOwnProviders(next.providers);
      setProviderList(next.providerList);
    },
    /** Keep a reloaded list. Ignored when Settings replaced the list meanwhile. */
    async updateList(previous: ProviderList, next: ProviderList) {
      if (providerList()?.url !== previous.url) return;
      setProviderList(next);
      await save("providerList", next);
    },
    async setRegion(region: string) {
      const next = { ...settings(), region };
      setSettings(next);
      await save("settings", next);
    },
    async togglePlayback(mode: "shuffle" | "repeat") {
      const next = { ...settings(), [mode]: !settings()[mode] };
      setSettings(next);
      await save("settings", next);
    },
    async setVideoVisible(visible: boolean) {
      const next = { ...settings(), videoVisible: visible };
      setSettings(next);
      await save("settings", next);
    },
    restoreLibrarySettings(values: Settings, list: ProviderList | null) {
      setProviderList(list);
      setSettings({ ...settings(), keys: values.keys, playlist: values.playlist });
    },
    /** Replace everything without saving after storage is cleared. */
    reset(values: {
      settings: Settings;
      providers: Provider[];
      providerList: ProviderList | null;
    }) {
      setSettings(values.settings);
      setOwnProviders(values.providers);
      setProviderList(values.providerList);
    },
  };
}
