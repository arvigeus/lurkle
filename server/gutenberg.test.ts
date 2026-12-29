import { afterEach, expect, it, vi } from "vite-plus/test";
import { handleGutenberg } from "./gutenberg";
afterEach(() => vi.unstubAllGlobals());
const lookup = (id: string) =>
  handleGutenberg(new Request("https://example.org/api/gutenberg?id=" + id));
it("requests only numbered plain text books", async () => {
  const fetcher = vi.fn(async () => new Response("Test"));
  vi.stubGlobal("fetch", fetcher);
  expect((await lookup("../x")).status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
  expect(await (await lookup("123")).text()).toBe("Test");
  expect(fetcher).toHaveBeenCalledWith(
    "https://www.gutenberg.org/cache/epub/123/pg123.txt",
    expect.anything(),
  );
});
it("rejects non-text responses", async () => {
  vi.stubGlobal(
    "fetch",
    async () => new Response("error", { headers: { "Content-Type": "text/html" } }),
  );
  expect((await lookup("123")).status).toBe(404);
});
