import Gamepad2 from "@lucide/solid/icons/gamepad-2";
import { lazy, Loading, onSettled, Show, useContext } from "solid-js";
import type { JSX } from "@solidjs/web";
import BookOpen from "@lucide/solid/icons/book-open";
import BoomBox from "@lucide/solid/icons/boom-box";
import Clapperboard from "@lucide/solid/icons/clapperboard";
import Music from "@lucide/solid/icons/eighth-notes";
import Settings from "@lucide/solid/icons/settings";
import Tv from "@lucide/solid/icons/tv";
import TvMinimalPlay from "@lucide/solid/icons/tv-minimal-play";
import { SPACE_LABEL, SPACES, type Space } from "../spaces";
import { AppContext } from "./context";
import { NoticeList } from "./NoticeList";

const SettingsDialog = lazy(() => import("../settings/SettingsDialog"));
const PlayerBar = lazy(() => import("../playback/PlayerBar"));
const VideoDialog = lazy(() => import("../playback/VideoDialog"));

const ICONS: Record<Space, typeof Music> = {
  movies: Clapperboard,
  series: TvMinimalPlay,
  music: Music,
  books: BookOpen,
  radio: BoomBox,
  television: Tv,
  games: Gamepad2,
};

/** Check the subscribed provider list this often; it reloads once an hour old. */
const LIST_CHECK_INTERVAL = 10 * 60 * 1000;

export function Shell(props: { children?: JSX.Element }) {
  const app = useContext(AppContext);

  onSettled(() => {
    // Startup and returning to the tab respect the same persisted check time.
    let running = false;
    async function refreshList() {
      const list = app.settings.providerList();
      if (!list || running || document.hidden) return;
      running = true;
      try {
        // Only people with a list load the code that reads one.
        const { isStale, refreshProviderList } = await import("../providers/list");
        if (isStale(list)) await app.settings.updateList(list, await refreshProviderList(list));
      } catch {
        // The last copy stays in use; Settings shows when it was loaded.
      } finally {
        running = false;
      }
    }
    void refreshList();
    const timer = setInterval(refreshList, LIST_CHECK_INTERVAL);
    const onVisible = () => void refreshList();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  });

  return (
    <div class="flex h-dvh flex-col">
      <header class="shrink-0 border-b border-line">
        <div class="mx-auto flex h-[76px] w-[min(1440px,100%-96px)] items-center justify-between max-md:h-[62px] max-md:w-[calc(100%-36px)]">
          <a
            href="/movies"
            class="flex items-center gap-2.5 text-[21px] font-semibold tracking-tight max-md:text-[19px]"
          >
            <img src="/icons/icon.svg" alt="" class="w-9" width="36" height="31" />
            Lurkle
          </a>
          <nav
            aria-label="Spaces"
            class="absolute left-1/2 flex -translate-x-1/2 gap-3 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:translate-x-0 max-md:justify-evenly max-md:gap-0 max-md:border-t max-md:border-line max-md:bg-bg max-md:px-1 max-md:pt-2 max-md:pb-[calc(8px+env(safe-area-inset-bottom))]"
          >
            {SPACES.map((space) => {
              const Icon = ICONS[space];
              return (
                <a
                  href={"/" + space + (app.remembered()[space] ?? "")}
                  aria-label={SPACE_LABEL[space]}
                  title={SPACE_LABEL[space]}
                  class="grid h-[46px] w-12 place-items-center rounded-[14px] text-icon hover:bg-white/5 hover:text-white data-active:bg-accent-soft data-active:text-accent max-md:size-11"
                >
                  <Icon size={22} stroke-width={1.8} />
                </a>
              );
            })}
          </nav>
          <button
            type="button"
            class="icon-btn"
            aria-label="Settings"
            title="Settings"
            onClick={() => app.openSettings()}
          >
            <Settings size={22} stroke-width={1.8} />
          </button>
        </div>
      </header>
      <main class="relative min-h-0 flex-1">
        {/* Each space's code loads on first visit; the header stays usable meanwhile. */}
        <Loading fallback={<p class="animate-pulse p-12 text-center text-muted">Loading…</p>}>
          {props.children}
        </Loading>
      </main>
      <Loading fallback={null}>
        <Show when={app.player.now()?.kind === "video"}>
          <VideoDialog />
        </Show>
        <Show when={app.player.now() && app.player.now()?.kind !== "video"}>
          <PlayerBar />
        </Show>
        <Show when={app.settingsRequest()}>
          {(request) => <SettingsDialog request={request()} />}
        </Show>
      </Loading>
      <NoticeList />
    </div>
  );
}
