#!/usr/bin/env node
/**
 * Contrast comparison: does anything read worse in tree B than in tree A?
 *
 * Every story of packages/ui, web and native (through react-native-web), is
 * mounted from both trees side by side in one Chromium, in each theme and each
 * state. Scenes painted the same are counted; the others are pictured, the
 * ground is read from the pixels and each word, icon, edge and mark is judged.
 *
 *   node scripts/contrast-compare.mjs --a origin/main --b HEAD
 *   node scripts/contrast-compare.mjs --a origin/main --b . --only form/Button
 *
 *   --a, --b <ref|dir>      the two trees; a ref needs no checkout (B: default `.`)
 *   --only <folder,...>     only these story folders, e.g. `form/Button,layout`
 *   --platform <web,native> default both
 *   --states <list>         default rest,hover,focus,pressed,click (click gives selected and opened)
 *   --text <number,...>     more passes with this text contrast declared, e.g. 7
 *   --seeds <file.json>     more passes with brand colours: [{ "name", "primary", "secondary",
 *                           "night"?: { "primary", "secondary" } }]
 *   --known <file.json>     findings with a reason: [{ "story"?, "what"?, "state"?, "theme"?,
 *                           "platform"?, "reason" }], `*` matches anything. A FAIL cannot be stated.
 *   --out <dir>             bundles, `report.txt` and every finding in `findings.ndjson`
 *   --workers <n>           browsers at once, default 3
 *   --browser <path>        a Chromium other than Playwright's own (or CONTRAST_BROWSER)
 *
 * Exits 1 when a contrast fails, or when something is painted another way or was
 * not read and no `--known` entry says why; 2 when the run itself could not be made.
 * Disabled controls are read where a story shows one. Not read: photos and canvas,
 * a tap's ripple,
 * what a story's `play` does, typed text, drag, right click, a real device.
 */
import { fork } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { flatPalette, movedColours, report } from "./lib/contrast-compare-report.mjs";
import { bundle, openTree, storyFiles } from "./lib/contrast-compare-trees.mjs";
import { STATES } from "./lib/contrast-compare-visit.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

function readOptions() {
  const text = (value) => ({ type: "string", ...(value !== undefined && { default: value }) });
  const { values } = parseArgs({
    options: {
      a: text(), b: text("."), only: text(""), platform: text("web,native"), states: text(STATES.join(",")), text: text(""),
      seeds: text(), known: text(), out: text(join(tmpdir(), "contrast-compare")), workers: text("3"), browser: text(process.env.CONTRAST_BROWSER ?? ""),
    },
  });
  if (!values.a) throw new Error("--a <ref|dir> is missing");
  const list = (value) => value.split(",").map((part) => part.trim()).filter(Boolean);
  const json = (file) => (file ? JSON.parse(readFileSync(file, "utf8")) : []);
  const states = list(values.states);
  const stranger = states.find((state) => !STATES.includes(state));
  if (stranger) throw new Error(`--states: no state "${stranger}"`);
  return { ...values, only: list(values.only), platforms: list(values.platform), states, themes: themesOf(list(values.text).map(Number), json(values.seeds)), known: json(values.known), workers: Number(values.workers) };
}

function themesOf(texts, seeds) {
  const modes = ["light", "dark"];
  const plain = [undefined, ...texts].flatMap((text) => modes.map((mode) => ({ name: text ? `${mode}-${text}` : mode, mode, text })));
  const branded = seeds.flatMap((seed) =>
    modes.map((mode) => {
      const { primary, secondary } = (mode === "dark" && seed.night) || seed;
      return { name: `${seed.name}-${mode}`, mode, primary, secondary };
    }),
  );
  return [...plain, ...branded];
}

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

const unopened = (platform, file, why) => ({ list: "unread", platform, story: `${file.replace(/\.stories\.tsx$/, "")} › *`, state: "all", why });

/** Bundles both trees and lists the files to read, and those only one tree has. */
async function build(options, trees, onFinding) {
  const jobs = [];
  for (const platform of options.platforms) {
    const lists = trees.map((tree) => storyFiles(tree, platform, options.only));
    await Promise.all(trees.map((tree, i) => bundle(tree, platform, lists[i], { root: ROOT, out: join(options.out, "AB"[i], platform) })));
    const [a, b] = lists.map((list) => new Set(list));
    jobs.push(...[...a.intersection(b)].map((file) => ({ platform, file })));
    [...a.symmetricDifference(b)].forEach((file) => onFinding(unopened(platform, file, `the file is on ${a.has(file) ? "A" : "B"} only`)));
  }
  if (jobs.length === 0) throw new Error("no story file matches");
  jobs[0].first = true;
  return jobs;
}

/** Hands the files to the browsers; a browser that dies names the file it held. */
function readAll(jobs, options, url, onFinding) {
  const count = { stories: 0, scenes: 0, painted: 0, pictured: 0, late: 0, sameControl: 0 };
  const queue = [...jobs];
  const palettes = [];
  const one = () =>
    new Promise((done) => {
      const { themes, states, browser } = options;
      const child = fork(join(HERE, "contrast-compare-worker.mjs"), [JSON.stringify({ root: ROOT, url, themes, states, browser })]);
      let holding = null;
      const next = () => {
        holding = queue.shift() ?? null;
        child.send(holding);
      };
      child.on("message", ({ kind, value }) => {
        if (kind === "finding") return onFinding(value);
        if (kind === "palettes") return palettes.push(...value);
        if (kind === "done") {
          for (const key of Object.keys(count)) count[key] += value[key];
          process.stderr.write(`\r${jobs.length - queue.length}/${jobs.length} files, ${count.scenes} scenes `);
        }
        return next();
      });
      child.on("exit", (code) => {
        if (!holding) return done();
        const { platform, file } = holding;
        onFinding(unopened(platform, file, `the browser stopped (${code})`));
        return done(one());
      });
    });
  return Promise.all(Array.from({ length: Math.min(options.workers, jobs.length) }, one)).then(() => ({ count, palettes }));
}

async function main() {
  const started = Date.now();
  const options = readOptions();
  mkdirSync(options.out, { recursive: true });
  const warn = (text) => console.warn(`[contrast-compare] ${text}`);
  const trees = [options.a, options.b].map((input) => openTree(input, { root: ROOT, out: options.out, warn }));
  const findings = [];
  const log = createWriteStream(join(options.out, "findings.ndjson"));
  const onFinding = (finding) => {
    findings.push(finding);
    log.write(`${JSON.stringify(finding)}\n`);
  };
  const jobs = await build(options, trees, onFinding);
  const server = await serve(options.out);
  const { count, palettes } = await readAll(jobs, options, server.url, onFinding);
  server.close();
  log.end();
  const moved = palettes.flatMap(({ theme, a, b }) => movedColours(flatPalette(a), flatPalette(b), theme));
  const { lines, failed } = report({ findings, moved, known: options.known, count });
  const head = `A ${trees[0].name}\nB ${trees[1].name}\n${options.themes.length} themes, ${Math.round((Date.now() - started) / 1000)} s`;
  const whole = [head, "", ...lines].join("\n");
  writeFileSync(join(options.out, "report.txt"), `${whole}\n`);
  console.log(`\n${whole}\nEvery finding: ${join(options.out, "findings.ndjson")}`);
  return failed ? 1 : 0;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(`[contrast-compare] ${error.message}`);
  process.exitCode = 2;
}
