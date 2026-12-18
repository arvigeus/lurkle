// Joins the iptv-org TV datasets once per build into /channels.json, so browsers
// download one prepared list. A failure only warns: the app then joins the live
// datasets itself, more slowly.
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import type { Plugin } from "vite-plus";
import { joinChannels } from "../src/sources/iptv";

const DEV_CACHE = "node_modules/.cache/lurkle/channels.json";
const DEV_CACHE_AGE = 24 * 60 * 60 * 1000;

async function prepare(): Promise<string | undefined> {
  try {
    const rows = await joinChannels(AbortSignal.timeout(120_000));
    if (!rows.length) throw new Error("the directory is empty");
    return JSON.stringify(rows);
  } catch (error) {
    console.warn(
      "[channels] Using the live TV directory instead:",
      error instanceof Error ? error.message : error,
    );
  }
}

export function channels(): Plugin {
  return {
    name: "lurkle:channels",
    applyToEnvironment: (environment) => environment.name === "client",
    async generateBundle() {
      const json = await prepare();
      if (json) this.emitFile({ type: "asset", fileName: "channels.json", source: json });
    },
    // The dev server keeps a copy for a day instead of joining at every start.
    configureServer(server) {
      let pending: Promise<string | undefined> | undefined;
      async function cached() {
        try {
          const { mtimeMs } = await stat(DEV_CACHE);
          if (Date.now() - mtimeMs < DEV_CACHE_AGE) return await readFile(DEV_CACHE, "utf8");
        } catch {
          // No copy yet.
        }
        const json = await prepare();
        if (json) {
          await mkdir("node_modules/.cache/lurkle", { recursive: true });
          await writeFile(DEV_CACHE, json);
        }
        return json;
      }
      server.middlewares.use("/channels.json", (_request, response) => {
        pending ??= cached();
        void pending.then((json) => {
          if (!json) {
            pending = undefined;
            response.statusCode = 404;
            return response.end();
          }
          response.setHeader("Content-Type", "application/json");
          response.end(json);
        });
      });
    },
  };
}
