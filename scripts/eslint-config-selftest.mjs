// Selftest for `@12-apps/eslint-config` on both ESLint versions its peer range
// allows.
//
// This repository lints on ESLint 9, so nothing else here runs the config on 10.
// `eslint-plugin-react` calls context methods ESLint 10 removed: without
// `fixupPluginRules` in react-plugin.js, 9 stays green and 10 dies on every file.
//
// Each case is a process of its own. The plugin caches the React version it
// detects, and that detection is the removed call: after one ESLint 9 case in the
// same process, a broken ESLint 10 case passes.
//
// It asserts on the rule id, never the severity: `eslint-plugin-only-warn` turns
// errors into warnings.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { lintJsx } from "../packages/eslint-config/__tests__/lint-jsx.mjs";

const LABEL = "[eslint-config]";
const RULE = "react/jsx-key";
const SOURCE = "export const List = () => [1, 2].map((n) => <li>{n}</li>);\n";
const CASES = [
  { entry: "react-internal", exportName: "config", major: "9" },
  { entry: "react-internal", exportName: "config", major: "10" },
  { entry: "next-js", exportName: "nextJsConfig", major: "9" },
  { entry: "next-js", exportName: "nextJsConfig", major: "10" },
];

/** What is wrong with a case's result, or null. */
function problem({ version, messages }, major) {
  if (version.split(".")[0] !== major) return `resolved ESLint ${version}`;
  const fatal = messages.find((message) => message.fatal);
  if (fatal) return `fatal: ${fatal.message}`;
  if (messages.some((message) => message.ruleId === RULE)) return null;
  return `${RULE} did not report; got: ${messages.map((m) => m.ruleId).join(", ") || "nothing"}`;
}

async function runCase(testCase) {
  const name = `${testCase.entry} on ESLint ${testCase.major}`;
  try {
    const wrong = problem(await lintJsx({ ...testCase, source: SOURCE }), testCase.major);
    if (!wrong) return console.log(`${LABEL} ${name}: ${RULE} reports`);
    console.error(`${LABEL} selftest FAILED: ${name}: ${wrong}`);
  } catch (error) {
    console.error(`${LABEL} selftest FAILED: ${name}: ${error.message}`);
  }
  process.exitCode = 1;
}

function runAll() {
  const self = fileURLToPath(import.meta.url);
  const failed = CASES.filter(
    (_, index) => spawnSync(process.execPath, [self, String(index)], { stdio: "inherit" }).status !== 0,
  );
  if (failed.length > 0) process.exit(1);
  console.log(`${LABEL} selftest: ${CASES.length} cases ok`);
}

const index = process.argv[2];
if (index === undefined) runAll();
else await runCase(CASES[Number(index)]);
