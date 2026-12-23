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

const indentOf = (line) => line.length - line.trimStart().length;
const isBlankOrComment = (line) => line.trim() === "" || /^\s*#/.test(line);

/** Every `id:` in the workflow, so a renamed step can be told from a missing one. */
function readStepIds(lines) {
  return new Set(
    lines.flatMap((line) => {
      const id = /^\s*(?:-\s+)?id:\s*([\w-]+)\s*$/.exec(line);
      return id ? [id[1]] : [];
    }),
  );
}

/** The one `- name: Announce…` line: its index and the indent of its `-`. */
function findAnnounceStep(lines, path) {
  const nameLine = new RegExp(`^(\\s*)-\\s+name:\\s*["']?${STEP_NAME}["']?\\s*$`);
  const starts = lines.flatMap((line, index) => (nameLine.test(line) ? [index] : []));
  if (starts.length !== 1) {
    throw new Error(`expected exactly one step named "${STEP_NAME}" in ${path}, found ${starts.length}`);
  }
  return { start: starts[0], stepIndent: indentOf(lines[starts[0]]) };
}

/** The lines up to `stop`'s first match (all of them when none matches). */
function until(lines, stop) {
  const end = lines.findIndex(stop);
  return end === -1 ? lines : lines.slice(0, end);
}

/** A block scalar's text: folded (`>`) joins with spaces, literal (`|`) with newlines. */
function blockScalar(following, keyIndent, style) {
  const text = until(following, (line) => line.trim() !== "" && indentOf(line) <= keyIndent).map((line) =>
    line.trim(),
  );
  return style.startsWith("|") ? text.join("\n") : text.filter(Boolean).join(" ");
}

/** Every `if:` value among the step's own keys (those indented one level under `-`). */
function ifValues(body, keyIndent) {
  return body.flatMap((line, index) => {
    const key = indentOf(line) === keyIndent && !isBlankOrComment(line) ? /^\s*if:\s*(.*)$/.exec(line) : null;
    if (!key) return [];
    const rest = key[1].trim();
    return [/^[>|][+-]?$/.test(rest) ? blockScalar(body.slice(index + 1), keyIndent, rest) : rest];
  });
}

/** @returns {{ expression: string, stepIds: Set<string> }} */
function readAnnounceIf(path) {
  const lines = readFileSync(path, "utf8").split("\n");
  const { start, stepIndent } = findAnnounceStep(lines, path);
  // The step ends at the next line (not blank, not a comment) at its own indent or shallower.
  const body = until(lines.slice(start + 1), (line) => !isBlankOrComment(line) && indentOf(line) <= stepIndent);
  const found = ifValues(body, stepIndent + 2);
  if (found.length !== 1) {
    throw new Error(`expected exactly one if: on "${STEP_NAME}" in ${path}, found ${found.length}`);
  }
  const expression = found[0].trim();
  const wrapped = /^\$\{\{([\s\S]*)\}\}$/.exec(expression);
  return { expression: wrapped ? wrapped[1].trim() : expression, stepIds: readStepIds(lines) };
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
 * @typedef {(run: Run) => string | boolean} Node
 * @typedef {{ tokens: Token[], at: number }} Cursor
 */

const truthy = (value) => value !== "" && value !== false;
const equal = (a, b) =>
  typeof a === "string" && typeof b === "string" ? a.toLowerCase() === b.toLowerCase() : a === b;

/** @param {Cursor} cursor */
const isOp = (cursor, value) => cursor.tokens[cursor.at]?.kind === "op" && cursor.tokens[cursor.at].value === value;

/** @param {Cursor} cursor */
function expect(cursor, value) {
  if (!isOp(cursor, value)) {
    throw new Error(`expected "${value}" in the announce if:, found ${cursor.tokens[cursor.at]?.value ?? "the end"}`);
  }
  cursor.at++;
}

/** A status function: always() is true, the others compare the job's state so far. */
function statusCall(name) {
  if (name === "always") return () => true;
  return (run) => run.status === name;
}

/** `env.X`, `steps.<id>.outcome` or `steps.<id>.outputs.<x>`; a step the scenario left out is an error. */
function pathValue(path) {
  const [root, a, b, c] = path.split(".");
  if (root === "env") return (run) => run.env[a] ?? "";
  return (run) => {
    if (!(a in run.outcomes)) throw new Error(`the scenario does not say how step "${a}" ended`);
    return b === "outcome" ? run.outcomes[a] : (run.outputs?.[a]?.[c] ?? "");
  };
}

const LEAVES = {
  string: (value) => () => value,
  call: statusCall,
  path: pathValue,
};

/** @param {Cursor} cursor @returns {Node} */
function parsePrimary(cursor) {
  const token = cursor.tokens[cursor.at];
  if (!token) throw new Error("the announce if: ends early");
  cursor.at++;
  if (token.kind === "op" && token.value === "(") {
    const inner = parseOr(cursor);
    expect(cursor, ")");
    return inner;
  }
  const leaf = LEAVES[token.kind];
  if (!leaf) throw new Error(`unexpected "${token.value}" in the announce if:`);
  return leaf(token.value);
}

/** @param {Cursor} cursor @returns {Node} */
function parseUnary(cursor) {
  if (!isOp(cursor, "!")) return parsePrimary(cursor);
  cursor.at++;
  const operand = parseUnary(cursor);
  return (run) => !truthy(operand(run));
}

/**
 * One left-associative binary level: `operators` maps each operator this
 * level takes to how it combines its two sides.
 * @param {Cursor} cursor @param {(cursor: Cursor) => Node} next
 * @param {Record<string, (l: Node, r: Node) => Node>} operators @returns {Node}
 */
function parseLevel(cursor, next, operators) {
  let left = next(cursor);
  let op = Object.keys(operators).find((value) => isOp(cursor, value));
  while (op) {
    cursor.at++;
    left = operators[op](left, next(cursor));
    op = Object.keys(operators).find((value) => isOp(cursor, value));
  }
  return left;
}

const COMPARISONS = {
  "==": (l, r) => (run) => equal(l(run), r(run)),
  "!=": (l, r) => (run) => !equal(l(run), r(run)),
};
const ANDS = {
  "&&": (l, r) => (run) => {
    const value = l(run);
    return truthy(value) ? r(run) : value;
  },
};
const ORS = {
  "||": (l, r) => (run) => {
    const value = l(run);
    return truthy(value) ? value : r(run);
  },
};

/** @param {Cursor} cursor */
const parseComparison = (cursor) => parseLevel(cursor, parseUnary, COMPARISONS);
/** @param {Cursor} cursor */
const parseAnd = (cursor) => parseLevel(cursor, parseComparison, ANDS);
/** @param {Cursor} cursor */
function parseOr(cursor) {
  return parseLevel(cursor, parseAnd, ORS);
}

/** @returns {(run: Run) => boolean} */
function compile(source) {
  const cursor = { tokens: tokenize(source), at: 0 };
  const root = parseOr(cursor);
  if (cursor.at !== cursor.tokens.length) {
    throw new Error(`unexpected "${cursor.tokens[cursor.at].value}" after the end of the announce if:`);
  }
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
