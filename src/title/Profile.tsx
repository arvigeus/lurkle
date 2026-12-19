import { createMemo, For, Show } from "solid-js";
import { webLink } from "../lib/url";
import { staffFacts, type StaffProfile } from "../sources/staffProfile";

// Parse in an inert template. Only text and validated links reach the live page.
function description(html: string) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const parts: { text: string; href?: string }[] = [];
  function visit(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push({ text: node.textContent ?? "" });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as Element;
    if (element.matches("script,style,iframe,object")) return;
    if (element.matches("a")) {
      const href = webLink(element.getAttribute("href"));
      parts.push({ text: element.textContent || href || "", href });
      return;
    }
    element.childNodes.forEach(visit);
    if (element.matches("br,li,p,div,h1,h2,h3,blockquote"))
      parts.push({ text: element.matches("p") ? "\n\n" : "\n" });
  }
  template.content.childNodes.forEach(visit);
  while (parts.length && !parts.at(-1)?.text.trim()) parts.pop();
  return parts;
}

export function Profile(props: { person: StaffProfile }) {
  const facts = createMemo(() => staffFacts(props.person));
  const bio = createMemo(() => description(props.person.description ?? ""));
  return (
    <section class="mb-5 space-y-3 text-muted wrap-anywhere">
      <Show when={props.person.name.native}>
        <p lang={props.person.languageV2 === "Japanese" ? "ja" : undefined}>
          {props.person.name.native}
        </p>
      </Show>
      <Show when={facts().length}>
        <dl class="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <For each={facts()}>
            {(fact) => (
              <div>
                <dt class="inline font-semibold text-fg">{fact.label}:</dt>{" "}
                <dd class="inline">{fact.value}</dd>
              </div>
            )}
          </For>
        </dl>
      </Show>
      <Show when={bio().length}>
        <p class="whitespace-pre-line">
          <For each={bio()}>
            {(part) =>
              part.href ? (
                <a href={part.href} target="_blank" rel="noopener noreferrer" class="link">
                  {part.text}
                </a>
              ) : (
                part.text
              )
            }
          </For>
        </p>
      </Show>
    </section>
  );
}
