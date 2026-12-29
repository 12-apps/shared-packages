#!/usr/bin/env node
/**
 * Contrast gate: does every word and icon of packages/ui hold the contrast its
 * theme declares?
 *
 * Every story, web and native (through react-native-web), is mounted in a light
 * and a dark theme, each at the library's default and at a declared 7, at rest,
 * hovered, focused, pressed and after a click on each control. The ink and the
 * ground are the ones the styles state, checked against the pixels, and every
 * word is drawn in the repo's own font. The numbers are the theme's: none is
 * written here.
 *
 *   node scripts/contrast-gate.mjs                     every story
 *   node scripts/contrast-gate.mjs --only form/Button  only these story folders
 *   node scripts/contrast-gate.mjs --changed <ref>     only the components a change since <ref> reaches
 *     --most <n>        at most n of them: the change's own first, then an even spread
 *                       of the rest. How many stories that leaves out is printed.
 *   node scripts/contrast-gate.mjs --themes light,dark  only these themes, and their lines of the list
 *   node scripts/contrast-gate.mjs --shard 2/3         one of three parts of the components, of about as many stories each
 *   node scripts/contrast-gate.mjs --resume            what an interrupted run left in --out is not read again,
 *                       as long as packages/, scripts/ and the themes are the same
 *   node scripts/contrast-gate.mjs --update            take what no longer fails off the list
 *
 *   --platform <web,native>, --out <dir>, --workers <n>, --browser <path>: as in contrast-compare.mjs
 *
 * What fails today is in `.contrast-exceptions.json`, one line for each component,
 * platform, theme and state: how many pairs of colours fail there, the lowest
 * contrast, and a hash of the pairs (scripts/lib/contrast-gate-ledger.mjs). A
 * failure that is not listed fails, a line that no longer fails has to go, and a
 * component may not be over what origin/main allows it in a theme: `--update`
 * lowers the list and never raises it.
 * A disabled control is read and written to `findings.ndjson`; it does not fail.
 * A scene that could not be read is a failure like any other.
 *
 * Not held: edges, fills, focus rings and large drawings, photos and canvas, a
 * tap's ripple, what a story's `play` does. A word that a backdrop covers, or
 * that is clipped away, is not read, nor one on a photo: how many is printed.
 * The browser's own bubble on an empty required field is kept shut (it fades in
 * over the story in its own time), and a story that sends the browser to another
 * page stays where it is.
 *
 * Exits 1 when the gate fails, 2 when the run itself could not be made.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { build, readAll, serve } from "./lib/contrast-compare-run.mjs";
import { inPart, openTree } from "./lib/contrast-compare-trees.mjs";
import { STATES } from "./lib/contrast-compare-visit.mjs";
import { componentOf, editedComponents, evaluate, failuresOf, inReach, inThemes, lower, reached, shardOf, spread, swapped } from "./lib/contrast-gate-ledger.mjs";
import { readLedger, summarize } from "./lib/exception-ledger.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LABEL = "[contrast]";
const LEDGER_PATH = ".contrast-exceptions.json";
const REASON = "read before the gate (FUT-8226)";
/** A change to one of these can change what any story reads. */
const THE_GATE = /^(packages\/pdf\/src\/fonts\/|scripts\/(contrast-|lib\/contrast-)|packages\/ui\/(package|entries\.native)\.json$)/;

/** A palette of the kind a host states for the night. The library's own dark one hides what a raised surface does. */
const NIGHT = { background: { default: "#0b1020", paper: "#141a2e" }, primary: "#7c9cf5", secondary: "#e58fb4" };
const THEMES = [undefined, 7].flatMap((text) => [
  { name: text ? `light-${text}` : "light", mode: "light", text },
  { name: text ? `dark-${text}` : "dark", mode: "dark", text, ...NIGHT },
]).sort((a, b) => b.mode.localeCompare(a.mode));

function readOptions() {
  const text = (value) => ({ type: "string", default: value });
  const { values } = parseArgs({
    options: {
      only: text(""), changed: { type: "string" }, most: text("0"), shard: text("1/1"), resume: { type: "boolean", default: false }, themes: text(THEMES.map(({ name }) => name).join(",")), update: { type: "boolean", default: false }, platform: text("web,native"),
      out: text(join(tmpdir(), "contrast-gate")), workers: text("3"), browser: text(process.env.CONTRAST_BROWSER ?? ""),
    },
  });
  const list = (value) => value.split(",").map((part) => part.trim()).filter(Boolean);
  return { ...values, only: list(values.only), platforms: list(values.platform), states: STATES, themes: THEMES.filter(({ name }) => list(values.themes).includes(name)), workers: Number(values.workers), most: Number(values.most) || Infinity, root: ROOT, hold: true };
}

const git = (...args) => execFileSync("git", ["-c", "core.quotePath=false", ...args], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 2 ** 26 });
const tryGit = (...args) => { try { return git(...args); } catch { return null; } };
const hasMain = () => tryGit("rev-parse", "--verify", "--quiet", "origin/main^{commit}") !== null;

/** main's list, or null when main has none yet. A main that cannot be read is an error, never "none yet". */
function readBase() {
  if (!hasMain()) tryGit("fetch", "--no-tags", "--depth=1", "origin", "main:refs/remotes/origin/main");
  if (!hasMain()) throw new Error("origin/main could not be read, so the list cannot be held against it: git fetch origin main");
  const raw = tryGit("show", `origin/main:${LEDGER_PATH}`);
  return raw === null ? null : readLedger("", { existsSync: () => true, readFileSync: () => raw });
}

const pathOf = (file) => `packages/ui/src/${file}`;

/** About how many stories: what the source exports. */
const storiesOf = (file) => readFileSync(join(ROOT, pathOf(file)), "utf8").match(/^export const /gm)?.length ?? 0;

/** One job a component: its stories share what they have shown, and a line of the list is about all of them. The longest first, so no worker ends on one. */
function byComponent(jobs) {
  const job = ([name, of]) => {
    const files = of.map(({ file }) => file).sort();
    return { name, platform: of[0].platform, file: of[0].file, files, stories: files.reduce((sum, file) => sum + storiesOf(file), 0) };
  };
  return [...Map.groupBy(jobs, componentOf)].map(job).sort((a, b) => b.stories - a.stories);
}

/** The components a change since `ref` reaches: through imports, or through an edited line of the list. */
function changedJobs(jobs, graphs, { changed: ref, most }, ledger, base) {
  const changed = git("diff", "--name-only", git("merge-base", ref, "HEAD").trim()).split("\n").filter(Boolean);
  const edited = editedComponents(ledger, base ?? new Map());
  const everything = changed.some((file) => THE_GATE.test(file));
  const hit = new Set(Object.entries(graphs).flatMap(([platform, graph]) => {
    const files = jobs.filter((job) => job.platform === platform).flatMap((job) => job.files);
    return reached({ files, graph, changed, storyPath: pathOf }).map((file) => componentOf({ platform, file }));
  }));
  const its = (job) => edited.has(job.name) || changed.some((file) => file.startsWith(`${dirname(pathOf(job.file))}/`));
  return spread(jobs.filter((job) => everything || its(job) || hit.has(job.name)), most, its);
}

/** What a capped run did not read is said, with its size; `::warning::` puts it on the pull request's checks. */
function sayLeft({ taken, left }) {
  if (left.length === 0) return;
  const stories = left.reduce((sum, job) => sum + job.stories, 0);
  console.log(`::warning::${LABEL} NOT READ HERE: about ${stories} stories of ${left.length} components this change reaches (${taken.length} components are read). The daily run reads them: ${left.map(({ name }) => name).join(", ")}`);
}

/** What a reading depends on: another tree, another reader or other themes, and nothing kept is used. */
function stampOf({ themes }) {
  const trees = git("rev-parse", "HEAD:packages", "HEAD:scripts");
  return createHash("sha256").update(trees).update(git("diff", "HEAD", "--", "packages", "scripts")).update(JSON.stringify(themes)).digest("hex");
}

/** Each component is written as soon as it is read, so a run that is stopped goes on from there. */
function openStore(options) {
  const stamp = stampOf(options);
  const dir = join(options.out, "read");
  if (!options.resume) rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const pathFor = ({ name }) => join(dir, `${name.replace(/\W+/g, "_")}.json`);
  const kept = readdirSync(dir).map((file) => JSON.parse(readFileSync(join(dir, file), "utf8"))).filter((one) => one.stamp === stamp);
  return { kept, keep: (job, read) => writeFileSync(pathFor(job), JSON.stringify({ stamp, name: job.name, platform: job.platform, ...read })) };
}

async function read(jobs, options) {
  const store = openStore(options);
  const names = new Set(jobs.map(({ name }) => name));
  const done = store.kept.filter(({ name }) => names.has(name));
  const kept = new Set(done.map(({ name }) => name));
  if (kept.size > 0) console.log(`${LABEL} ${kept.size} components were read by the run before this one.`);
  const found = new Map(jobs.map(({ name }) => [name, []]));
  const server = await serve(options.out);
  const left = jobs.filter(({ name }) => !kept.has(name));
  await readAll(left, options, server.url, (finding, { name }) => found.get(name).push(finding), (job, count, seconds) => {
    const one = { count, seconds, findings: found.get(job.name) };
    store.keep(job, one);
    done.push({ name: job.name, platform: job.platform, ...one });
  });
  server.close();
  const read = new Map(done.map((one) => [one.name, one.findings]));
  const findings = jobs.flatMap(({ name }) => read.get(name) ?? found.get(name));
  writeFileSync(join(options.out, "findings.ndjson"), findings.map((one) => `${JSON.stringify(one)}\n`).join(""));
  return { findings, ...totals(done) };
}

/** The counts of every component, and the minutes a worker spent on each platform. */
function totals(done) {
  const sum = (key, of = done) => of.reduce((total, { count }) => total + count[key], 0);
  const count = Object.fromEntries(["stories", "scenes", "pictured", "repeated", "held", "covered", "photo"].map((key) => [key, sum(key)]));
  const spent = [...Map.groupBy(done, ({ platform }) => platform)].map(([platform, of]) => `${platform} ${sum("stories", of)} stories in ${(of.reduce((total, { seconds }) => total + seconds, 0) / 60).toFixed(1)} min of one worker`);
  return { count, spent: spent.join(", ") };
}

function update(failing, ledger, mine, base) {
  const outOfReach = [...ledger].filter(([finding]) => !mine.has(finding));
  const { grew, next } = lower({ failing, ledger: mine, base, outOfReach, reason: REASON });
  if (grew) {
    console.error(`${LABEL} --update refuses to raise the list over origin/main's:\n  ${grew.join("\n  ")}`);
    return 1;
  }
  writeFileSync(join(ROOT, LEDGER_PATH), `${JSON.stringify(next, null, 2)}\n`);
  console.log(`${LABEL} wrote ${LEDGER_PATH}: ${Object.keys(next).length} entries.`);
  return 0;
}

function check(failing, mine, base, count) {
  const { failures, counts } = evaluate({ failing, ledger: mine, base, label: LABEL, ledgerPath: LEDGER_PATH });
  if (failures.length > 0) {
    console.error(`${LABEL} ${failures.length} failure(s):\n\n${failures.map((one) => `  - ${one}`).join("\n\n")}\n\n  Fixed some? node scripts/contrast-gate.mjs --only <group/Component> --update rewrites that component's lines, never upwards.`);
    return 1;
  }
  const moved = base ? swapped(mine, base) : [];
  if (moved.length > 0) console.log(`::warning::${LABEL} these lines name other pairs than origin/main's, and no fewer: ${moved.join("; ")}`);
  console.log(summarize({ label: LABEL, total: count.held, noun: "words and icons read", counts, burndown: "the PR that fixes a component deletes its lines" }));
  return 0;
}

async function main() {
  const started = Date.now();
  const options = readOptions();
  mkdirSync(options.out, { recursive: true });
  const ledger = readLedger(join(ROOT, LEDGER_PATH), { existsSync, readFileSync });
  const base = readBase();
  const { jobs: all, graphs } = await build(options, [openTree(ROOT, {})]);
  const components = byComponent(all);
  const unknown = options.only.filter((part) => !all.some(({ file }) => inPart(file, part)));
  if (unknown.length > 0) throw new Error(`--only names no story: ${unknown.join(", ")}`);
  const chosen = options.changed ? changedJobs(components, graphs, options, ledger, base) : { taken: components, left: [] };
  const jobs = shardOf(chosen.taken, options.shard);
  sayLeft(chosen);
  if (jobs.length === 0) {
    console.log(`${LABEL} the change reaches no component.`);
    return 0;
  }
  const { findings, count, spent } = await read(jobs, options);
  const known = options.only.length > 0 || options.platforms.length < 2 ? null : new Set(components.map(({ name }) => name));
  const mine = inThemes(inReach(ledger, new Set(jobs.map(({ name }) => name)), known), options.themes.map(({ name }) => name));
  const off = findings.filter(({ verdict }) => verdict === "off").length;
  console.log(`\n${LABEL} ${jobs.length} of ${components.length} components, ${count.stories} stories, ${count.scenes} scenes, ${count.pictured} pictured, ${count.repeated} stories whose controls another had shown (not hovered, focused and pressed again), ${off} disabled under the number, ${count.covered} covered or clipped away, ${count.photo} on a photo, ${Math.round((Date.now() - started) / 1000)} s (${spent}). Every reading that does not hold: ${join(options.out, "findings.ndjson")}`);
  const failing = failuresOf(findings);
  return options.update ? update(failing, ledger, mine, base) : check(failing, mine, base, count);
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(`${LABEL} ${error.message}`);
  process.exitCode = 2;
}
