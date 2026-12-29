// What the ui-tokens self-test (`../ui-tokens-selftest.mjs`) can only prove on
// DISK (FUT-8228): the scope and `no-story`, read from a small tree, and the gate
// itself run in a small repository. Each is a temporary folder, removed again.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { collectFindings } from "./ui-tokens-collect.mjs";
import { SCANNER_FILES } from "./ui-tokens-scanner-changed.mjs";

function writeAll(root, files) {
  for (const [path, source] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), source);
  }
}

function inFolder(work) {
  const root = mkdtempSync(join(tmpdir(), "ui-tokens-selftest-"));
  try {
    return work(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// ---- scope and `no-story` ----------------------------------------------------

const BAD = `export const look = (theme) => ({ color: theme.palette.primary.main });`;
const drawn = (name) => `export const ${name} = () => <div />;`;
/** A small repository nobody listed anywhere: what is found comes from the folders alone. */
const TREE = {
  "packages/ui/src/components/form/New/New.styles.ts": BAD,
  "packages/ui/src/components/form/New/New.look.native.ts": BAD,
  "packages/app-shell/src/react/new.ts": BAD,
  "packages/report-builder/src/react/new.ts": BAD,
  "packages/payments/frontend/src/new.ts": BAD,
  "packages/ui/src/tokens/new.ts": BAD,
  "packages/ui/src/components/form/New/New.test.ts": BAD,
  "packages/ui/src/index.ts": `export * from './components/form/Told'; export * from './components/form/Nested'; export { Untold, renderRow, Sizes, type Shape } from './components/form/Untold/Untold';`,
  "packages/ui/src/index.native.ts": `export { Told } from './components/form/Told/Told'; export { OnlyNative } from './components/form/OnlyNative/OnlyNative';`,
  "packages/ui/src/components/form/Told/index.ts": `export * from './Told';`,
  "packages/ui/src/components/form/Told/Told.tsx": drawn("Told"),
  "packages/ui/src/components/form/Told/Told.native.tsx": drawn("Told"),
  "packages/ui/src/components/form/Told/Told.stories.tsx": `import { Told } from './Told'; /* Untold */ export const A = () => <Told />;`,
  "packages/ui/src/components/form/Untold/Untold.tsx": `${drawn("Untold")} ${drawn("renderRow")} export const Sizes = { small: 1 }; export type Shape = string;`,
  "packages/ui/src/components/form/Nested/index.ts": `export * from './Nested';`,
  "packages/ui/src/components/form/Nested/Nested.tsx": `export const Nested = styled('div')({ margin: 0 });`,
  "packages/ui/src/components/form/OnlyNative/OnlyNative.native.tsx": drawn("OnlyNative"),
};
const FOUND_IN_TREE = [
  "packages/app-shell/src/react/new.ts — role-ink ×1",
  "packages/payments/frontend/src/new.ts — role-ink ×1",
  "packages/report-builder/src/react/new.ts — role-ink ×1",
  "packages/ui/src/components/form/Nested/Nested.tsx — no-story ×1",
  "packages/ui/src/components/form/New/New.look.native.ts — role-ink ×1",
  "packages/ui/src/components/form/New/New.styles.ts — role-ink ×1",
  "packages/ui/src/components/form/OnlyNative/OnlyNative.native.tsx — no-story ×1",
  "packages/ui/src/components/form/Untold/Untold.tsx — no-story ×1",
];

/** The findings of {@link TREE}. */
export const findingsOfNewTree = () => inFolder((root) => {
  writeAll(root, TREE);
  return collectFindings(root);
});

/** Is {@link findingsOfNewTree}'s answer the one stated above? */
export function treeFailures(tree) {
  const found = [...tree.counts].map(([key, n]) => `${key} ×${n}`).sort();
  if (JSON.stringify(found) === JSON.stringify(FOUND_IN_TREE)) return [];
  return [`a new tree: expected\n      ${FOUND_IN_TREE.join("\n      ")}\n    got\n      ${found.join("\n      ")}`];
}

// ---- the gate's own use of the scanner's door ----------------------------------

const LEDGER = ".ui-tokens-exceptions.json";
const ONE_FILE = "packages/app-shell/src/react/new.ts";
const ledgerOf = (count) => JSON.stringify({ [`${ONE_FILE} — role-ink ×${count}`]: "grandfathered: a colour the self-test puts there" });
const GATE = resolve("scripts/ui-tokens-gate.mjs");

/** A hook that runs this test names ITS repository in the environment: the small one must not be read as that. */
const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));

/** A repository whose `origin/main` holds the scanner of today and `files`. */
function repositoryOf(root, files) {
  const git = (...args) => execFileSync("git", ["-c", "user.name=selftest", "-c", "user.email=selftest@localhost", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd: root, env: cleanEnv(), stdio: "ignore" });
  writeAll(root, { ...Object.fromEntries(SCANNER_FILES.map((path) => [path, readFileSync(path, "utf8")])), ...files });
  git("init");
  git("add", ".");
  git("commit", "-m", "main");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
}

const runGate = (root, ...args) => spawnSync(process.execPath, [GATE, ...args], { cwd: root, env: cleanEnv(), encoding: "utf8" });
const expect = (what, result, status, words) => (result.status === status && `${result.stdout}${result.stderr}`.includes(words) ? []
  : [`the gate, ${what}: expected exit ${status} and "${words}", got ${result.status}: ${result.stdout}${result.stderr}`]);

/** The gate run in a small repository: a gain listed in the ledger passes only when the scanner moved, for the check and for `--update`. */
export const doorFailures = () => inFolder((root) => {
  repositoryOf(root, { [ONE_FILE]: BAD, [LEDGER]: ledgerOf(1) });
  writeAll(root, { [ONE_FILE]: `${BAD}\n${BAD.replace("look", "other")}`, [LEDGER]: ledgerOf(2) });
  const run = (...args) => runGate(root, ...args);
  const shut = [...expect("same scanner", run(), 1, "the ledger only shrinks"), ...expect("same scanner, --update", run("--update"), 1, "refuses to raise")];
  writeAll(root, { [SCANNER_FILES[0]]: "export const RULES = [];" });
  return [...shut, ...expect("changed scanner", run(), 0, "may rise"), ...expect("changed scanner, --update", run("--update"), 0, "wrote")];
});

const CLEAN = "export const nothing = 1;\n";
const PART = ONE_FILE.replace("new.ts", "part.ts");
const listed = (path, entry = "grandfathered: a colour the self-test puts there") => JSON.stringify({ [`${path} — role-ink ×1`]: entry });

/** A finding moved from main's file into `PART`: `main` is what main holds besides, `entry` its ledger's word on the finding. */
const moveInto = (main, entry) => inFolder((root) => {
  repositoryOf(root, { [ONE_FILE]: BAD, [LEDGER]: listed(ONE_FILE, entry), ...main });
  writeAll(root, { [ONE_FILE]: CLEAN, [PART]: BAD, [LEDGER]: listed(PART) });
  return runGate(root);
});

/** What git and main's ledger say about a split: only a file main does not have may take a finding, and never an exempt one. */
export const splitFailures = () => [
  ...expect("a split into a new file", moveInto({}), 0, "clean"),
  ...expect("a finding put in a file of main's", moveInto({ [PART]: CLEAN }), 1, "the ledger only shrinks"),
  ...expect("a finding main exempts", moveInto({}, { kind: "exempt", why: "an argued raw value the self-test puts there" }), 1, "the ledger only shrinks"),
];
