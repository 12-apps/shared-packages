import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The harness behind scripts/verify-released-selftest.mjs: a fake `git` and
 * `npm` on PATH, and the real scripts/verify-released.mjs run over both. The
 * cases live in the selftest; this file only stages the world they run in.
 */

const VERIFY = join(dirname(fileURLToPath(import.meta.url)), "..", "verify-released.mjs");

/** A `git` that answers `tag --list <prefix>-v*` from the plan. */
const FAKE_GIT = `#!/usr/bin/env node
const { readFileSync } = require("node:fs");
const plan = JSON.parse(readFileSync(process.env.FAKE_PLAN, "utf8"));
const args = process.argv.slice(2);
if (args[0] === "tag" && args[1] === "--list") {
  const pkg = args[2].replace(/-v\\*$/, "");
  const entry = plan[pkg];
  if (entry && entry.tag) process.stdout.write(entry.tag + "\\n");
}
process.exit(0);
`;

/** An `npm view` that answers from the plan; no `versions` means "not on the registry". */
const FAKE_NPM = `#!/usr/bin/env node
const { existsSync, readFileSync, writeFileSync } = require("node:fs");
const plan = JSON.parse(readFileSync(process.env.FAKE_PLAN, "utf8"));
const args = process.argv.slice(2);
if (args[0] === "view") {
  // Look the entry up by its npm NAME, which a fixture may set independently of
  // its directory key — the two differ for real packages.
  const key = Object.keys(plan).find(
    (k) => (plan[k].npmName || "@selftest/" + k) === args[1],
  );
  const entry = key ? plan[key] : null;
  if (!entry || !entry.versions) process.exit(1);
  // \`lateVersion\` models npm's read-after-write lag: the registry has accepted
  // the publish but does not serve it until a later read. \`lateAfter\` reads are
  // answered without it, everything after includes it.
  let versions = entry.versions;
  if (entry.lateVersion) {
    const counts = existsSync(process.env.FAKE_NPM_CALLS)
      ? JSON.parse(readFileSync(process.env.FAKE_NPM_CALLS, "utf8"))
      : {};
    counts[key] = (counts[key] || 0) + 1;
    writeFileSync(process.env.FAKE_NPM_CALLS, JSON.stringify(counts));
    if (counts[key] > (entry.lateAfter || 1)) versions = [...versions, entry.lateVersion];
  }
  process.stdout.write(JSON.stringify(versions));
}
process.exit(0);
`;

/** Runs the real scripts/verify-released.mjs over a scripted git and npm. */
export function verify(plan, env = {}) {
  const root = mkdtempSync(join(tmpdir(), "verify-released-selftest-"));
  const bin = join(root, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "package.json"), '{"type":"commonjs"}\n');
  for (const [name, source] of [
    ["git", FAKE_GIT],
    ["npm", FAKE_NPM],
  ]) {
    writeFileSync(join(bin, name), source);
    chmodSync(join(bin, name), 0o755);
  }

  // `npmName` lets a fixture make the DIRECTORY basename differ from the npm
  // name, which is the only shape that can catch `prefix` and `name` being
  // swapped. It is not hypothetical: `packages/payments/backend` publishes as
  // `@12-apps/payments-backend`, so its tags are `backend-v*`. With every
  // fixture named after its own directory the two are interchangeable and the
  // suite passes either way.
  const dirs = Object.keys(plan).map((pkg) => {
    const dir = join(root, pkg);
    mkdirSync(dir);
    const npmName = plan[pkg].npmName ?? `@selftest/${pkg}`;
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: npmName }));
    return dir;
  });

  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  const npmCalls = join(root, "npm-calls.json");
  writeFileSync(npmCalls, "{}");

  const run = spawnSync(process.execPath, [VERIFY], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      PUBLISH_DIRS: dirs.join(" "),
      FAKE_PLAN: planFile,
      FAKE_NPM_CALLS: npmCalls,
      // No waiting unless a case asks for it. The re-read schedule is minutes
      // long by design (lib/release-state.mjs), which is right in CI and would
      // make this suite unrunnable.
      RELEASE_ABSENCE_RECHECK_MS: "",
      GITHUB_STEP_SUMMARY: "",
      // Empty unless a case names a file of its own: in CI this suite runs
      // inside a job, and the hand-off the script writes (PROT-949) must never
      // land in that job's real GITHUB_ENV.
      GITHUB_ENV: "",
      PUBLISH_INCOMPLETE: "",
      PUBLISH_WEDGED: "",
      PUBLISH_ACCEPTED: "",
      ...env,
    },
  });
  return { status: run.status, output: `${run.stdout}${run.stderr}` };
}
