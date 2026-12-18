// Apart from regions.ts, whose country list the first screen doesn't need.

/** The country of the browser's first language that names or implies one, or US. */
export function browserRegion(): string {
  const languages = typeof navigator === "undefined" ? [] : navigator.languages;
  for (const language of languages) {
    try {
      const region = new Intl.Locale(language).maximize().region;
      if (region && /^[A-Z]{2}$/.test(region)) return region;
    } catch {
      // Not a language tag.
    }
  }
  return "US";
}
