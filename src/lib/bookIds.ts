export const archiveId = /^(?!bwb_)(?!.*librivox)[\w-][\w.-]*$/i;
export const gutenbergId = /^\d+$/;
export const standardEbooksId = /^[a-z0-9_-]+(?:\/[a-z0-9_-]+)+$/i;

export function bestIsbn(values: string[] = []) {
  let short: string | undefined;
  for (const raw of values) {
    const value = String(raw).replace(/[-\s]/g, "").toUpperCase();
    const digits = value.split("").map((c) => (c === "X" ? 10 : Number(c)));
    if (
      /^97[89]\d{10}$/.test(value) &&
      digits.reduce((sum, n, i) => sum + n * (i % 2 ? 3 : 1), 0) % 10 === 0
    )
      return value;
    if (
      /^\d{9}[\dX]$/.test(value) &&
      digits.reduce((sum, n, i) => sum + n * (10 - i), 0) % 11 === 0
    )
      short ??= value;
  }
  return short;
}
