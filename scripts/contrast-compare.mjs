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
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { flatPalette, movedColours, report } from "./lib/contrast-compare-report.mjs";
import { build, readAll, serve } from "./lib/contrast-compare-run.mjs";
import { openTree } from "./lib/contrast-compare-trees.mjs";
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
  const { jobs } = await build({ ...options, root: ROOT }, trees, onFinding);
  const server = await serve(options.out);
  const { count, palettes } = await readAll(jobs, { ...options, root: ROOT }, server.url, onFinding);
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
