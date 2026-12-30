// Every address that comes from a catalog, a provider or a saved setting
// passes through these checks before it reaches the page.

/** Normalised HTTPS address without credentials, otherwise undefined. */
export function secure(value: unknown): string | undefined {
  if (typeof value !== "string" || !value) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    // Not an address.
  }
}
