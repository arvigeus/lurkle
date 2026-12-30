import { createMemo, createSignal, useContext } from "solid-js";
import { AppContext } from "../app/context";
import { describeError } from "../lib/http";
import type { Book } from "../media";
import { sameProvider, type Provider } from "../providers/provider";

import { seriesTitle } from "../sources/discovery";
import {
  builtinSearch,
  readingPartUrl,
  readingProviderName,
  gapProvider,
} from "../providers/reading";
import { useTitleAddress } from "./parts";

export function useReadingSelection(book: () => Book, tab: () => string | undefined) {
  const app = useContext(AppContext);
  const address = useTitleAddress();
  const [choice, setChoice] = createSignal<{ id: string; provider: Provider | "builtin" }>();
  const [requested, setRequested] = createSignal<string>();
  const resume = {
    start: () => {
      setRequested(book().id);
      address.set({ tab: tab() });
    },
    pending: () => requested() === book().id,
    cancel: () => setRequested(undefined),
  };
  function select(provider?: Provider | "builtin") {
    resume.cancel();
    setChoice(provider ? { id: book().id, provider } : undefined);
    address.set({ tab: tab() });
  }
  const preference = createMemo(() => {
    const current = choice();
    if (!current || current.id !== book().id) return;
    const provider = current.provider;
    if (provider === "builtin") return provider;
    return app.settings.providers().find((p) => sameProvider(p, provider));
  });
  const selected = () => {
    const provider = preference();
    return provider === "builtin" ? undefined : provider;
  };
  const searchProvider = createMemo(() =>
    gapProvider(
      book(),
      app.settings.providers(),
      preference() === "builtin" ? builtinSearch(book()) : selected(),
    ),
  );
  function open(part: string, read?: () => void, provider = selected()) {
    if (!provider) return read?.();
    try {
      app.player.openProvider(
        part ? book().name + " · " + part : book().name,
        provider,
        readingPartUrl(part ? { ...book(), name: seriesTitle(book()) } : book(), provider, part),
      );
    } catch (error) {
      if (read) return read();
      app.notify(describeError(error, "Couldn’t open this selection."));
    }
  }
  return {
    resume,
    searchName: () => searchProvider().name,
    search: (part: string) => open(part, undefined, searchProvider()),
    selected,
    select,
    open,
    builtin: () => ({
      name: readingProviderName(book()),
      checked: preference() === "builtin",
      select: () => select("builtin"),
      auto: () => select(),
    }),
  };
}
