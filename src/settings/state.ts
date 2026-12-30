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

  function apply(values: Partial<typeof initial>) {
    if (values.settings) setSettings(values.settings);
    if (values.providers) setOwnProviders(values.providers);
    if (values.providerList !== undefined) setProviderList(values.providerList);
  }

  return {
    settings,
    keys,
    ownProviders,
    providerList,
    providers,
    /** A manual refresh persists just the list, leaving the other drafts alone. */
    async save(next: Partial<typeof initial>) {
      await saveAll(next);
      apply(next);
    },
    /** Keep a reloaded list. Ignored when Settings replaced the list meanwhile. */
    async updateList(previous: ProviderList, next: ProviderList) {
      if (providerList() !== previous) return;
      await save("providerList", next);
      if (providerList() === previous) setProviderList(next);
    },
    async setRegion(region: string) {
      const next = { ...settings(), region };
      setSettings(next);
      await save("settings", next);
    },
    async setAmbientPins(ambientPins: NonNullable<Settings["ambientPins"]>) {
      const next = { ...settings(), ambientPins };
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
    /** Apply a committed import or a full reset to the live settings. */
    reset: apply,
  };
}
