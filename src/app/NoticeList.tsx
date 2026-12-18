import { For, Show, useContext } from "solid-js";
import { AppContext } from "./context";

export function NoticeList() {
  const app = useContext(AppContext);
  return (
    <div
      class="pointer-events-none fixed inset-x-0 bottom-[calc(var(--spacing-bar)+28px)] z-50 flex flex-col items-center gap-2 px-4 max-md:bottom-[calc(var(--spacing-bar)+90px)]"
      role="status"
    >
      <For each={app.notices.list()}>
        {(notice) => (
          <div class="pointer-events-auto flex items-center gap-3 rounded-xl border border-line bg-panel px-4 py-3 shadow-xl">
            <span>{notice.message}</span>
            <Show when={notice.action}>
              {(action) => (
                <button
                  type="button"
                  class="font-semibold text-accent"
                  onClick={() => {
                    app.notices.dismiss(notice.id);
                    action().run();
                  }}
                >
                  {action().label}
                </button>
              )}
            </Show>
          </div>
        )}
      </For>
    </div>
  );
}
