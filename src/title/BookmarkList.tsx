import { createBookmarkScroll } from "./bookmarkScroll";
import type { JSX } from "@solidjs/web";

export function BookmarkList(props: { index?: number; class: string; children: JSX.Element }) {
  let list!: HTMLOListElement;
  createBookmarkScroll(
    () => props.index,
    (index) => list.children[index]?.scrollIntoView({ block: "nearest" }),
  );
  return (
    <ol ref={list} class={[props.class, "[&>li]:scroll-mt-16 [&>li]:scroll-mb-24"]}>
      {props.children}
    </ol>
  );
}
