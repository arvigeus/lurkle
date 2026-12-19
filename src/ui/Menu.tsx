import { createUniqueId } from "solid-js";
import ChevronDown from "@lucide/solid/icons/chevron-down";
import type { JSX } from "@solidjs/web";

/**
 * A button with a menu below it. The menu is a popover, so it sits above
 * everything and closes on Escape or a click elsewhere.
 */
export function Menu(props: {
  id?: string;
  label: JSX.Element;
  class?: string;
  title?: string;
  disabled?: boolean;
  children: JSX.Element;
}) {
  const id = props.id ?? createUniqueId();
  let button!: HTMLButtonElement;
  let menu!: HTMLDivElement;
  function place() {
    const box = button.getBoundingClientRect();
    const width = Math.min(340, window.innerWidth - 16);
    menu.style.width = width + "px";
    menu.style.left = Math.max(8, Math.min(box.left, window.innerWidth - width - 8)) + "px";
    menu.style.top = box.bottom + 6 + "px";
    menu.style.maxHeight = Math.max(160, window.innerHeight - box.bottom - 18) + "px";
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        popovertarget={id}
        title={props.title}
        disabled={props.disabled}
        class={props.class ?? "btn"}
      >
        {props.label}
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        onBeforeToggle={(event) => event.newState === "open" && place()}
        // Choosing an item closes the menu.
        onClick={(event) =>
          event.target instanceof Element && event.target.closest("a, button") && menu.hidePopover()
        }
        class="scrollbar-thin fixed m-0 overflow-auto rounded-xl border border-line bg-panel p-1.5 text-fg shadow-2xl"
      >
        {props.children}
      </div>
    </>
  );
}

/** Without a ready action, both halves open the options menu. */
export function SplitMenu(props: {
  label: JSX.Element;
  options: string;
  action?: { name: string; run: () => void };
  children: JSX.Element;
}) {
  const id = createUniqueId();
  return (
    <div class="inline-flex">
      <button
        type="button"
        class="btn btn-primary rounded-r-none"
        title={props.action?.name ?? props.options}
        popovertarget={props.action ? undefined : id}
        onClick={() => props.action?.run()}
      >
        {props.label}
      </button>
      <Menu
        id={id}
        class="btn btn-primary rounded-l-none border-l border-black/20 px-3"
        title={props.options}
        label={
          <>
            <ChevronDown size={16} />
            <span class="sr-only">{props.options}</span>
          </>
        }
      >
        {props.children}
      </Menu>
    </div>
  );
}

export function MenuItem(props: {
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
  note?: string;
  children: JSX.Element;
}) {
  const content = (
    <>
      <span class="block truncate">{props.children}</span>
      {props.note && <small class="block text-xs text-muted">{props.note}</small>}
    </>
  );
  const style =
    "block w-full rounded-lg px-3 py-2 text-left hover:bg-white/5 disabled:hover:bg-transparent";
  return props.href ? (
    <a role="menuitem" href={props.href} target="_blank" rel="noopener noreferrer" class={style}>
      {content}
    </a>
  ) : (
    <button
      role="menuitem"
      type="button"
      class={style}
      disabled={props.disabled}
      onClick={() => props.onClick?.()}
    >
      {content}
    </button>
  );
}
