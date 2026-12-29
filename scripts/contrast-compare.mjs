#!/usr/bin/env node
/**
 * Contrast comparison: does anything read worse in tree B than in tree A?
 *
 * Every story of packages/ui, web and native (through react-native-web), is
 * mounted from both trees side by side in one Chromium, in each theme and each
 * state. Scenes painted the same in the same places are counted; the others are
 * pictured, the ground is read from the pixels and each word, icon, edge and
 * mark is judged. A change of colour is taken as judged only when that very
 * paint of that very element was read on both sides and the change was seen
 * there. Every other is listed.
 *
 *   node scripts/contrast-compare.mjs --a origin/main --b HEAD
 *   node scripts/contrast-compare.mjs --a origin/main --b . --only form/Button
 *
 *   --a, --b <ref|dir>      the two trees; a ref needs no checkout (B: default `.`)
 *   --only <folder,...>     only these story folders, e.g. `form/Button,layout`; each must match one
 *   --platform <web,native> default both
 *   --states <list>         default rest,hover,focus,pressed,click (click gives selected and opened)
 *   --text <number,...>     more passes with this text contrast declared, e.g. 7. A theme that
 *                           carries no number is painted as ever and held to the defaults of
 *                           packages/ui/src/tokens/contrast.core.ts, its text to this number
 *   --seeds <file.json>     more passes with brand colours: [{ "name", "primary", "secondary",
 *                           "night"?: { "primary", "secondary" } }]
 *   --known <file.json>     findings with a reason: [{ "story"?, "what"?, "state"?, "theme"?,
 *                           "platform"?, "reason" }], `*` matches anything. A FAIL and a crash
 *                           cannot be stated, nor a throw, unless both trees threw the same text in
 *                           the same story and state; the report says what each entry covered
 *   --out <dir>             bundles, `report.txt` and every finding in `findings.ndjson`
 *   --workers <n>           browsers at once, default 3
 *   --browser <path>        a Chromium other than Playwright's own (or CONTRAST_BROWSER)
 *
 * Exits 1 when a contrast fails, when a story threw on one tree or otherwise than
 * on the other, when a browser stopped, or when something is painted another way,
 * was not read or threw alike and no `--known` entry says why; 2 when the run
 * itself could not be made or read no story.
 *
 * Read at one width, 1280 px. Disabled controls are read where a story shows one.
 * Not read: the inside of photos and canvas, a tap's ripple, the browser's own
 * list of a select, what a story's `play` does, typed text, drag, right click, a
 * real device. Read with a limit: every control of a story is hovered and focused
 * at once, so a list with one hovered row shows its last; a control with the name
 * and the looks of one already clicked in the same story is counted, not clicked;
 * of an icon of many tones only the strongest is judged, and of a photo or a
 * gradient none, so each is told as not read when its ground moved; a see-through
 * fill is told when it changes, not when only its ground does; a shape of a
 * drawing is read against the page, so one that another shape meets is told when
 * its colour moves; two scenes are compared by a list of properties; a word no pixel
 * shows (scrolled away, clipped) is read on its ancestors' colours; a word under
 * a veil further down than 900 px is read by its own ink.
 */
import { fork } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { main } from "./lib/contrast-compare-run.mjs";
import { bundle, openTree } from "./lib/contrast-compare-trees.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

/** Serves each side's bundle, and nothing else, on this machine. */
async function serve(out) {
  const server = createServer((request, response) => {
    const path = new URL(request.url, "http://local").pathname;
    if (path.endsWith("/")) {
      response.setHeader("content-type", "text/html; charset=utf-8");
      const css = existsSync(join(out, path, "stories.css")) ? '<link rel="stylesheet" href="stories.css">' : "";
      return response.end(`<!doctype html><html lang="en"><head>${css}</head><body><script src="stories.js"></script></body></html>`);
    }
    const file = /^\/[AB]\/(web|native)\/stories\.(js|css)$/.test(path) && join(out, path);
    if (!file) return response.writeHead(404).end();
    response.setHeader("content-type", path.endsWith(".js") ? "text/javascript; charset=utf-8" : "text/css");
    response.setHeader("cache-control", "max-age=86400");
    return response.end(readFileSync(file));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

const complain = (text) => console.error(`[contrast-compare] ${text}`);

process.exitCode = await main(process.argv.slice(2), {
  openTree: (input, out) => openTree(input, { root: ROOT, out, warn: complain }),
  bundle: (tree, platform, files, out) => bundle(tree, platform, files, { root: ROOT, out }),
  serve,
  start: ({ themes, states, browser }, url) => fork(join(HERE, "contrast-compare-worker.mjs"), [JSON.stringify({ root: ROOT, url, themes, states, browser })]),
  say: console.log,
  complain,
});
