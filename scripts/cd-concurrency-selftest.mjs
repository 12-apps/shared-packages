#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Pins WHERE cd.yml queues its releases (PROT-943).
 *
 * Every CI completion on main starts a CD run, a red CI's too: its `release`
 * job is skipped by the job's `if`, but a WORKFLOW-level concurrency group is
 * entered by the run itself. A group keeps one pending run, so that run, which
 * releases nothing, replaced the green release waiting there (seen 7 times in
 * the 300 runs to 2026-12-31, e.g. skipped run 52672072627 cancelling the
 * pending green 52672007605). On the `release` job the group is held only by a
 * job that runs: a green push's release or the watchdog's heal dispatch.
 *
 * So this reads cd.yml as text and checks:
 *   - no `concurrency:` at the workflow level;
 *   - the `release` job's `concurrency:` names the cd-<branch> group and never
 *     cancels a release in flight (`cancel-in-progress: false`);
 *   - that group resolves to `cd-main` for a merge's release AND the heal
 *     dispatch (where `workflow_run` is empty), so the two still queue as one,
 *     and to `cd-release/<x>` on a maintenance branch.
 *
 * `node scripts/cd-concurrency-selftest.mjs [path/to/cd.yml]`, or CD_WORKFLOW=…,
 * so it can be run against another revision of the file (origin/main fails it).
 * A path that names no file is a one-line usage error, exit 2.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const WORKFLOW =
  process.argv[2] ?? process.env.CD_WORKFLOW ?? join(HERE, "..", ".github", "workflows", "cd.yml");
const GROUP = "cd-${{ github.event.workflow_run.head_branch || github.ref_name }}";

const indentOf = (line) => line.length - line.trimStart().length;
const isContent = (line) => line.trim() !== "" && !/^\s*#/.test(line);

/** The lines of the block opened by `lines[start]`: those indented deeper than it. */
function blockAfter(lines, start) {
  const indent = indentOf(lines[start]);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => isContent(line) && indentOf(line) <= indent);
  return end === -1 ? rest : rest.slice(0, end);
}

/** The `concurrency:` mapping among the keys at `indent`, as { group, cancel }, or null. */
function concurrencyAt(lines, indent) {
  const start = lines.findIndex((line) => indentOf(line) === indent && /^\s*concurrency:\s*$/.test(line));
  if (start === -1) return null;
  const values = {};
  for (const line of blockAfter(lines, start).filter(isContent)) {
    const pair = /^\s*([\w-]+):\s*(.*?)\s*$/.exec(line);
    if (pair) values[pair[1]] = pair[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return { group: values.group, cancel: values["cancel-in-progress"] };
}

/** Any workflow-level `concurrency` key, in block, one-line scalar or flow form (`concurrency: ci-x`, `concurrency: { … }`). */
const workflowConcurrency = (lines) => lines.some((line) => indentOf(line) === 0 && /^concurrency\s*:/.test(line));

/** The `release` job's own lines, and the indent of its keys. */
function releaseJob(lines) {
  const jobs = lines.findIndex((line) => indentOf(line) === 0 && /^jobs:\s*$/.test(line));
  if (jobs === -1) throw new Error(`no top-level jobs: in ${WORKFLOW}`);
  const body = blockAfter(lines, jobs);
  const start = body.findIndex((line) => /^\s*release:\s*$/.test(line));
  if (start === -1) throw new Error(`no release job in ${WORKFLOW}`);
  const job = blockAfter(body, start);
  const keyIndent = Math.min(...job.filter(isContent).map(indentOf));
  return { job, keyIndent };
}

/**
 * The group name for one run, over the only expression shape the group uses:
 * `cd-${{ a || b }}` with each side a context path. Anything else throws.
 */
function resolveGroup(group, context) {
  const match = /^cd-\$\{\{\s*([\w.]+)\s*\|\|\s*([\w.]+)\s*\}\}$/.exec(group ?? "");
  if (!match) throw new Error(`the group is not cd-\${{ <a> || <b> }}: ${group}`);
  const read = (path) => path.split(".").reduce((value, key) => (value == null ? undefined : value[key]), context);
  return `cd-${read(match[1]) || read(match[2]) || ""}`;
}

const failures = [];
function check(name, ok, why) {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}`);
  if (!ok) failures.push(`${name}: ${why}`);
}

if (process.argv.length > 3 || !existsSync(WORKFLOW)) {
  const why = process.argv.length > 3 ? "one path at most" : `no file at ${WORKFLOW}`;
  console.error(`usage: node scripts/cd-concurrency-selftest.mjs [path/to/cd.yml] (${why})`);
  process.exit(2);
}
const lines = readFileSync(WORKFLOW, "utf8").split("\n");

check(
  "no concurrency at the workflow level",
  !workflowConcurrency(lines),
  "a workflow-level group is entered by a run whose release job is skipped, and it replaces the pending green release.",
);

check(
  "a workflow-level concurrency is found in its block, one-line and flow forms",
  [
    ["concurrency:", "  group: cd-x"],
    ["concurrency: cd-${{ github.ref_name }}"],
    ["concurrency: { group: cd-x, cancel-in-progress: false }"],
    ["concurrency : cd-x"],
  ].every(workflowConcurrency) && !workflowConcurrency(["# concurrency: cd-x", "jobs:", "  release:", "    concurrency:"]),
  "a top-level group in any YAML form would let skipped runs displace the pending release again.",
);

const { job, keyIndent } = releaseJob(lines);
const onJob = concurrencyAt(job, keyIndent);
check("the release job has a concurrency group", onJob !== null, "only a job that runs may hold the cd-<branch> group.");
check(
  `the release job's group is ${GROUP}`,
  onJob?.group === GROUP,
  `found ${onJob?.group}: the heal dispatch and a merge's release must share one group per branch.`,
);
check(
  "a release in flight is never cancelled (cancel-in-progress: false)",
  onJob?.cancel === "false",
  `found ${onJob?.cancel}: a half-run release leaves tags the registry never received.`,
);

const RUNS = [
  ["a merge's release on main", { github: { event: { workflow_run: { head_branch: "main" } }, ref_name: "main" } }, "cd-main"],
  ["the heal dispatch on main (workflow_run empty)", { github: { event: {}, ref_name: "main" } }, "cd-main"],
  ["a maintenance branch's release", { github: { event: { workflow_run: { head_branch: "release/ui-6.1.x" } }, ref_name: "main" } }, "cd-release/ui-6.1.x"],
];
for (const [name, context, expected] of RUNS) {
  let actual;
  try {
    actual = onJob ? resolveGroup(onJob.group, context) : undefined;
  } catch (error) {
    actual = error.message;
  }
  check(`${name} queues in ${expected}`, actual === expected, `it resolves to ${actual}.`);
}

let threw = false;
try {
  resolveGroup("cd-${{ format('{0}', github.ref_name) }}", {});
} catch {
  threw = true;
}
check("the resolver refuses a group shape it does not implement", threw, "it accepted an expression it cannot evaluate.");

if (failures.length > 0) {
  console.log(`\n${failures.length} failure(s):\n`);
  for (const failure of failures) console.log(`  FAIL  ${failure}\n`);
  process.exit(1);
}
console.log("\ncd.yml queues only the runs that release, one group per branch");
