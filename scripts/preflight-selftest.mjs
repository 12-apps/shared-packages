#!/usr/bin/env node
/**
 * Selftest for `pnpm preflight` (PROT-952): the root script runs the selective
 * tests and every gate of CI's `Quality / Static Gates` job, joined so a red
 * step stops it, and CLAUDE.md names the command.
 *
 * Usage: node scripts/preflight-selftest.mjs
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PREFLIGHT_STEPS, preflightDefects } from "./lib/preflight-steps.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const GOOD = PREFLIGHT_STEPS.map((step) => `pnpm ${step}`).join(" && ");
const without = (step) => GOOD.replace(`pnpm ${step}`, "true");

/** [the script, the defects it must report (a part of each line)] */
const TABLE = [
  [GOOD, []],
  [`node scripts/preflight-selftest.mjs && ${GOOD}`, []],
  [undefined, ["no `preflight` script"]],
  ["", ["no `preflight` script"]],
  ...PREFLIGHT_STEPS.map((step) => [without(step), [`does not run \`pnpm ${step}\``]]),
  [GOOD.replace("pnpm quality:knip", "pnpm quality:knip:update"), ["does not run `pnpm quality:knip`"]],
  [GOOD.replace("pnpm test:changed", "pnpm test:changed --uncommitted"), ["does not run `pnpm test:changed`"]],
  [GOOD.replace(" && pnpm quality:knip", " || pnpm quality:knip"), ["does not run `pnpm quality:complexity`", "does not run `pnpm quality:knip`", "other than `&&`"]],
  [GOOD.replaceAll(" && ", "; "), [...PREFLIGHT_STEPS.map((step) => `does not run \`pnpm ${step}\``), "other than `&&`"]],
  [`${GOOD} | tee preflight.log`, ["does not run `pnpm quality:flakiness`", "other than `&&`"]],
  ["pnpm quality:all", PREFLIGHT_STEPS.map((step) => `does not run \`pnpm ${step}\``)],
];

const failures = [];
for (const [script, want] of TABLE) {
  const got = preflightDefects(script);
  const same = got.length === want.length && want.every((part, at) => got[at].includes(part));
  if (!same) failures.push(`preflightDefects(${JSON.stringify(script)}): expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
}

const real = preflightDefects(JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).scripts?.preflight);
failures.push(...real.map((defect) => `package.json: ${defect}`));
if (!/`?pnpm preflight`?/.test(readFileSync(join(ROOT, "CLAUDE.md"), "utf8"))) failures.push("CLAUDE.md does not name `pnpm preflight`");

if (failures.length) {
  for (const failure of failures) console.error(`preflight selftest: ${failure}`);
  process.exit(1);
}
console.log(`preflight selftest: ${TABLE.length} rows ok, package.json and CLAUDE.md ok`);
