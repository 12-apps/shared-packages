#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Pins WHEN cd.yml's "Announce the release on Slack" step runs (PROT-82).
 *
 * The announce step is the only report of a release that anyone reads, and its
 * `if:` decides two things at once. A run where main moved under the release
 * fails on purpose in the tag step, yet the packages tagged before the move were
 * published and no later run will announce them, so that run must announce. Any
 * other red run (a failed publish, a tag step that crashed, a cancellation) must
 * not, or Slack says "Published to npm" about something that was not.
 *
 * Nothing exercises that expression short of a real release, so this reads the
 * `if:` text straight out of the workflow on disk and evaluates it over the
 * step outcomes of each kind of run. The evaluator accepts exactly the subset
 * the expression uses and throws on anything else: an edit that reaches for a
 * new function or operator fails here, rather than being evaluated by a guess.
 *
 * `node scripts/cd-announce-selftest.mjs [path/to/cd.yml]`, or CD_WORKFLOW=…;
 * the argument lets it run against another revision of the file (origin/main's
 * announces nothing when only the tag step failed, which the "moved only" case
 * catches).
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const WORKFLOW =
  process.argv[2] ?? process.env.CD_WORKFLOW ?? join(HERE, "..", ".github", "workflows", "cd.yml");
const STEP_NAME = "Announce the release on Slack";

// ── Finding the step ────────────────────────────────────────────────────────
// No YAML dependency exists here, so this is a narrow parse: the step's
// `- name:` line, then its `if:` among the keys indented under it, either
// inline or as a block scalar (`>-`, `>`, `|`), which the workflow uses.

/** @returns {{ expression: string, stepIds: Set<string> }} */
function readAnnounceIf(path) {
  const lines = readFileSync(path, "utf8").split("\n");
  const stepIds = new Set();
  for (const line of lines) {
    const id = /^\s*(?:-\s+)?id:\s*([\w-]+)\s*$/.exec(line);
    if (id) stepIds.add(id[1]);
  }

  const nameLine = new RegExp(`^(\\s*)-\\s+name:\\s*["']?${STEP_NAME}["']?\\s*$`);
  const starts = lines.flatMap((line, index) => (nameLine.test(line) ? [index] : []));
  if (starts.length !== 1) {
    throw new Error(`expected exactly one step named "${STEP_NAME}" in ${path}, found ${starts.length}`);
  }
  const start = starts[0];
  const stepIndent = /** @type {RegExpExecArray} */ (nameLine.exec(lines[start]))[1].length;
  const keyIndent = stepIndent + 2;

  /** @type {string[]} */
  const found = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "" || /^\s*#/.test(line)) continue;
    const indent = line.length - line.trimStart().length;
    if (indent <= stepIndent) break; // the next step, or the end of the list
    if (indent !== keyIndent) continue;
    const key = /^\s*if:\s*(.*)$/.exec(line);
    if (!key) continue;
    const rest = key[1].trim();
    if (/^[>|][+-]?$/.test(rest)) {
      const body = [];
      for (let j = i + 1; j < lines.length; j++) {
        const next = lines[j];
        if (next.trim() !== "" && next.length - next.trimStart().length <= keyIndent) break;
        body.push(next.trim());
      }
      found.push(rest.startsWith("|") ? body.join("\n") : body.filter(Boolean).join(" "));
    } else {
      found.push(rest);
    }
  }
  if (found.length !== 1) {
    throw new Error(`expected exactly one if: on "${STEP_NAME}" in ${path}, found ${found.length}`);
  }
  let expression = found[0].trim();
  const wrapped = /^\$\{\{([\s\S]*)\}\}$/.exec(expression);
  if (wrapped) expression = wrapped[1].trim();
  return { expression, stepIds };
}

// ── The evaluator ───────────────────────────────────────────────────────────
// GitHub's precedence: `!` binds tightest, then `==`/`!=`, then `&&`, then
// `||`; `&&`/`||` return an operand, and strings compare ignoring case.

const STATUS_FUNCTIONS = new Set(["success", "failure", "always", "cancelled"]);

/** @typedef {{ kind: string, value: string }} Token */

/** @returns {Token[]} */
function tokenize(source) {
  /** @type {Token[]} */
  const tokens = [];
  let i = 0;
  while (i < source.length) {
    const rest = source.slice(i);
    const space = /^\s+/.exec(rest);
    if (space) {
      i += space[0].length;
      continue;
    }
    const op = /^(&&|\|\||==|!=|!|\(|\))/.exec(rest);
    if (op) {
      tokens.push({ kind: "op", value: op[1] });
      i += op[1].length;
      continue;
    }
    const string = /^'((?:[^']|'')*)'/.exec(rest);
    if (string) {
      tokens.push({ kind: "string", value: string[1].replace(/''/g, "'") });
      i += string[0].length;
      continue;
    }
    const call = /^([a-zA-Z]+)\(\)/.exec(rest);
    if (call) {
      if (!STATUS_FUNCTIONS.has(call[1])) throw new Error(`unsupported function ${call[1]}() in the announce if:`);
      tokens.push({ kind: "call", value: call[1] });
      i += call[0].length;
      continue;
    }
    const path = /^(steps\.[\w-]+\.outcome|steps\.[\w-]+\.outputs\.[\w-]+|env\.\w+)(?![\w.-])/.exec(rest);
    if (path) {
      tokens.push({ kind: "path", value: path[1] });
      i += path[0].length;
      continue;
    }
    throw new Error(`unsupported token in the announce if: at "${rest.slice(0, 30)}"`);
  }
  return tokens;
}

/**
 * @typedef {{ status: "success" | "failure" | "cancelled",
 *   outcomes: Record<string, string>, outputs?: Record<string, Record<string, string>>,
 *   env: Record<string, string> }} Run
 */

/** @returns {(run: Run) => string | boolean} */
function compile(source) {
  const tokens = tokenize(source);
  let at = 0;
  const peek = () => tokens[at];
  const isOp = (value) => peek()?.kind === "op" && peek().value === value;
  const expect = (value) => {
    if (!isOp(value)) throw new Error(`expected "${value}" in the announce if:, found ${peek()?.value ?? "the end"}`);
    at++;
  };
  const truthy = (value) => value !== "" && value !== false;
  const equal = (a, b) =>
    typeof a === "string" && typeof b === "string" ? a.toLowerCase() === b.toLowerCase() : a === b;

  function primary() {
    const token = peek();
    if (!token) throw new Error("the announce if: ends early");
    if (isOp("(")) {
      at++;
      const inner = or();
      expect(")");
      return inner;
    }
    at++;
    if (token.kind === "string") return () => token.value;
    if (token.kind === "call") {
      const name = token.value;
      return (run) =>
        name === "always" ? true : name === "cancelled" ? run.status === "cancelled" : run.status === name;
    }
    if (token.kind === "path") {
      const [root, a, b, c] = token.value.split(".");
      if (root === "env") return (run) => run.env[a] ?? "";
      return (run) => {
        if (!(a in run.outcomes)) throw new Error(`the scenario does not say how step "${a}" ended`);
        return b === "outcome" ? run.outcomes[a] : (run.outputs?.[a]?.[c] ?? "");
      };
    }
    throw new Error(`unexpected "${token.value}" in the announce if:`);
  }
  function unary() {
    if (isOp("!")) {
      at++;
      const operand = unary();
      return (run) => !truthy(operand(run));
    }
    return primary();
  }
  function comparison() {
    let left = unary();
    while (isOp("==") || isOp("!=")) {
      const negate = peek().value === "!=";
      at++;
      const l = left;
      const r = unary();
      left = (run) => equal(l(run), r(run)) !== negate;
    }
    return left;
  }
  function and() {
    let left = comparison();
    while (isOp("&&")) {
      at++;
      const l = left;
      const r = comparison();
      left = (run) => {
        const value = l(run);
        return truthy(value) ? r(run) : value;
      };
    }
    return left;
  }
  function or() {
    let left = and();
    while (isOp("||")) {
      at++;
      const l = left;
      const r = and();
      left = (run) => {
        const value = l(run);
        return truthy(value) ? value : r(run);
      };
    }
    return left;
  }

  const root = or();
  if (at !== tokens.length) throw new Error(`unexpected "${peek().value}" after the end of the announce if:`);
  return (run) => truthy(root(run));
}

// ── The runs ────────────────────────────────────────────────────────────────
// The steps the `if:` reads, all green unless a case says otherwise. `status`
// is what success()/failure()/cancelled() see: the job's state so far.

const STEPS = ["tag", "npm", "first-publish", "publish", "verify"];
const MOVED = { RELEASE_BRANCH_MOVED: "ui" };

/** @param {Partial<Run>} run @returns {Run} */
function run({ status = "success", outcomes = {}, env = {}, outputs = {} }) {
  return {
    status,
    outcomes: { ...Object.fromEntries(STEPS.map((id) => [id, "success"])), ...outcomes },
    env,
    outputs,
  };
}

/** @type {[string, Run, boolean][]} */
const CASES = [
  ["all green", run({}), true],
  [
    "main moved only: tag step failed on purpose, npm, first-publish, publish and verify all succeeded",
    run({ status: "failure", outcomes: { tag: "failure" }, env: MOVED }),
    true,
  ],
  [
    "main moved and the tag step also reported TAG_FAILED",
    run({ status: "failure", outcomes: { tag: "failure" }, env: { ...MOVED, TAG_FAILED: "auth" } }),
    false,
  ],
  [
    "main moved, publish failed",
    run({ status: "failure", outcomes: { tag: "failure", publish: "failure" }, env: MOVED }),
    false,
  ],
  [
    "main moved, first-publish failed",
    run({ status: "failure", outcomes: { tag: "failure", "first-publish": "failure" }, env: MOVED }),
    false,
  ],
  [
    "main moved, npm upgrade failed",
    run({ status: "failure", outcomes: { tag: "failure", npm: "failure" }, env: MOVED }),
    false,
  ],
  [
    "main moved, verify failed",
    run({ status: "failure", outcomes: { tag: "failure", verify: "failure" }, env: MOVED }),
    false,
  ],
  [
    "tag step crashed with no hand-off",
    run({ status: "failure", outcomes: { tag: "failure" } }),
    false,
  ],
  [
    "build failed, so the tag step and the publishing steps were skipped",
    run({
      status: "failure",
      outcomes: { tag: "skipped", npm: "skipped", "first-publish": "skipped", publish: "skipped" },
    }),
    false,
  ],
  [
    "main moved, then the job was cancelled",
    run({ status: "cancelled", outcomes: { tag: "failure" }, env: MOVED }),
    false,
  ],
  [
    "TAG_FAILED alone (a tag push that failed, as on main before PROT-82)",
    run({ status: "failure", outcomes: { tag: "failure" }, env: { TAG_FAILED: "auth" } }),
    false,
  ],
];

// ── Checks ──────────────────────────────────────────────────────────────────

/** @type {string[]} */
const failures = [];
function check(name, ok, detail) {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}`);
  if (!ok) failures.push(`${name}\n    ${detail}`);
}

const { expression, stepIds } = readAnnounceIf(WORKFLOW);
console.log(`${WORKFLOW}\n  if: ${expression}\n`);

// A renamed step id makes `steps.<old>.outcome` the empty string, silently:
// every comparison against it would then read as a step that never ran.
for (const id of new Set([...expression.matchAll(/steps\.([\w-]+)\./g)].map((m) => m[1]))) {
  check(
    `the if: reads step "${id}", which exists in the workflow`,
    stepIds.has(id),
    `no step has id: ${id}, so its outcome would always be empty.`,
  );
}

const announce = compile(expression);
for (const [name, scenario, expected] of CASES) {
  const actual = announce(scenario);
  check(
    `${expected ? "announces" : "stays quiet"}: ${name}`,
    actual === expected,
    `expected the announce step to ${expected ? "run" : "be skipped"}, but it would ${actual ? "run" : "be skipped"}.`,
  );
}

// The evaluator must refuse what it does not know, or a future edit outside
// the subset would be evaluated by a guess and could pass.
for (const outside of ["contains(env.X, 'a')", "steps.tag.conclusion == 'success'", "github.ref == 'x'", "1 == 1"]) {
  let threw = false;
  try {
    compile(outside);
  } catch {
    threw = true;
  }
  check(`the evaluator refuses ${outside}`, threw, "it accepted an expression outside the subset it implements.");
}

if (failures.length > 0) {
  console.log(`\n${failures.length} failure(s):\n`);
  for (const failure of failures) console.log(`  FAIL  ${failure}\n`);
  process.exit(1);
}
console.log("\ncd.yml announces a release exactly when one shipped");
