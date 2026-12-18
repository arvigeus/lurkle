// Measures what a first visit downloads before the app can render: the entry
// script, everything it imports statically, and the CSS that index.html links.
// Run after `vp build`: `vpx scripts/size.ts [--files] [route…]`, where a route names the
// chunks a visit loads, joined by "+", such as TitleSpace+cinemeta+TitlePage.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const ROOT = ".cloudflare/output/v1/workers/default/assets";
const gzip = (file: string) => gzipSync(readFileSync(join(ROOT, file))).length;
const kb = (bytes: number) => (bytes / 1024).toFixed(1) + " KB";

const html = readFileSync(join(ROOT, "index.html"), "utf8");
const entry = /<script[^>]+src="\/([^"]+\.js)"/.exec(html)?.[1];
if (!entry) throw new Error("index.html has no entry script.");
const css = [...html.matchAll(/<link[^>]+href="\/([^"]+\.css)"/g)].map((m) => m[1]);
const preloads = [...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="\/([^"]+\.js)"/g)].map(
  (m) => m[1],
);

/** The file and every file it imports without `import()`. */
function staticGraph(start: string, seen = new Set<string>()): Set<string> {
  if (seen.has(start)) return seen;
  seen.add(start);
  const code = readFileSync(join(ROOT, start), "utf8");
  // Static imports only: `import … from "./x.js"` and `import "./x.js"`, not `import("./x.js")`.
  for (const match of code.matchAll(
    /(?:^|[;}\s])(?:import|export)\s*(?:[\w*{}\s,$]*from\s*)?["']\.\/([^"']+\.js)["']/g,
  ))
    staticGraph(join("assets", match[1]).replaceAll("\\", "/"), seen);
  return seen;
}

const initial = staticGraph(entry);
for (const file of preloads) initial.add(file);
const js = [...initial].reduce((sum, file) => sum + gzip(file), 0);
const style = css.reduce((sum, file) => sum + gzip(file), 0);
const page = gzip("index.html");

console.log("Initial JS   ", kb(js), `(${initial.size} files)`);
console.log("Initial CSS  ", kb(style), `(${css.length} files)`);
console.log("HTML         ", kb(page));

// A route's chunks on top of the initial load.
const assets = readdirSync(join(ROOT, "assets"));
const args = process.argv.slice(2);
const listFiles = args.includes("--files");
for (const route of args.filter((arg) => arg !== "--files")) {
  const graph = new Set<string>();
  for (const name of route.split("+")) {
    const file = assets.find((f) => f.startsWith(name + "-") && f.endsWith(".js"));
    if (!file) throw new Error(name + " is not a chunk of this build.");
    staticGraph("assets/" + file, graph);
  }
  const extra = [...graph].filter((f) => !initial.has(f));
  const bytes = extra.reduce((sum, f) => sum + gzip(f), 0);
  console.log(
    `${route}\n  +${kb(bytes)} JS (${extra.length} files); route total ${kb(js + style + bytes)}`,
  );
  if (listFiles)
    for (const file of extra.sort((a, b) => gzip(b) - gzip(a)))
      console.log("   ", kb(gzip(file)).padStart(8), file);
}
