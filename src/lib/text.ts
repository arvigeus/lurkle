// Small text helpers shared by catalogs and views.

/** Join the present values with a middle dot. */
export const joinInfo = (...values: (string | number | false | null | undefined)[]) =>
  values.filter((value) => value || value === 0).join(" · ");

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** Text of an HTML fragment: tags removed, line breaks kept, entities decoded. Render it only as text. */
export const plainText = (html: string | null | undefined) =>
  html
    ?.replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (entity, name: string) => {
      if (name[0] !== "#") return ENTITIES[name.toLowerCase()] ?? entity;
      const code =
        name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    })
    .trim() || undefined;

/** A text field of a submitted form; "" for files and missing fields. */
export function formText(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
}

/** First four characters of a date, such as 2021 of 2021-10-22. */
export const yearOf = (date: string | null | undefined) => date?.slice(0, 4) || undefined;

/** 4:05 for 245 seconds. */
export function clock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

/** "1 provider", "3 providers". */
export const count = (n: number, noun: string) => n + " " + noun + (n === 1 ? "" : "s");

/** Title without a trailing year, such as "Dune" of "Dune (2021)". */
export const bareTitle = (title: string) => title.replace(/\s*\(\d{4}\)$/, "");

/** Lower-case letters and digits only, for comparing names across catalogs. */
export const normalizeName = (name: string) =>
  bareTitle(name)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
