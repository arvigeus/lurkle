import { createSignal, Show } from "solid-js";
import { codeForName, flagEmoji, regionCode, regionName } from "../lib/regions";

/** Whether the system draws this text in color, as it does emoji. */
function drawnInColor(text: string): boolean {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return true;
  context.textBaseline = "top";
  context.font = '100px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  context.scale(0.01, 0.01);
  const pixel = (color: string) => {
    context.clearRect(0, 0, 100, 100);
    context.fillStyle = color;
    context.fillText(text, 0, 0);
    return context.getImageData(0, 0, 1, 1).data.join();
  };
  const light = pixel("#fff");
  return light === pixel("#000") && !light.startsWith("0,0,0,");
}

let checked = false;
/** Windows has color emoji but no flags. Only there does the flag font load. */
export function useFlagFontWhereNeeded() {
  if (checked) return;
  checked = true;
  if (drawnInColor("\u{1F60A}") && !drawnInColor(flagEmoji("CH")))
    document.documentElement.classList.add("flag-font");
}

/**
 * A country as its flag, from a code or a name. The name is its accessible
 * label and appears on hover and, after a tap, beside it. A tap never follows a
 * link the flag sits in. Countries without a flag stay as text.
 */
export function Flag(props: { country: string }) {
  const code = () => regionCode(props.country) || codeForName(props.country);
  const name = () => regionName(code()) || props.country;
  const emoji = () => flagEmoji(code());
  const [named, setNamed] = createSignal(false);
  return (
    <Show when={emoji()} fallback={<span>{name()}</span>}>
      {(flag) => {
        useFlagFontWhereNeeded();
        return (
          <span
            class="flag inline-flex items-center gap-1"
            role="img"
            aria-label={name()}
            title={name()}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setNamed((value) => !value);
            }}
          >
            {flag()}
            <Show when={named()}>
              <span class="font-sans text-[0.9em]">{name()}</span>
            </Show>
          </span>
        );
      }}
    </Show>
  );
}
