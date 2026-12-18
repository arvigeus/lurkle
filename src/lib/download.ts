/** Save `text` through the browser's downloads. */
export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  // The download starts asynchronously and needs the address until then.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
