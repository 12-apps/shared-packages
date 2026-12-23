// The harness scripts/release-tags-selftest.mjs runs scripts/release-tags.mjs in:
// a temp workspace, and a pnpm and a git on PATH that replay a scripted plan and
// record every call. Its own module so the self-test keeps room under the
// 400-line gate, as scripts/publish-selftest-harness.mjs does.
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const RELEASE_TAGS = join(HERE, "release-tags.mjs");

// ── The scripted pnpm ───────────────────────────────────────────────────────

/**
 * The `pnpm` the script under test will find on PATH.
 *
 * CommonJS and extensionless on purpose: it has to be spawnable as the bare word
 * `pnpm`, which is how release-tags.mjs invokes it. It identifies the package
 * from the directory it was run IN (release-tags.mjs runs each release inside
 * the package directory), appends that to a call log, and replays the plan entry
 * for this attempt — the LAST entry repeats, so a plan of one failing step keeps
 * failing however often it is retried. That is what makes "was it retried?"
 * answerable.
 */
const FAKE_PNPM = `#!/usr/bin/env node
const { appendFileSync, readFileSync, writeSync } = require("node:fs");
const { basename } = require("node:path");
const plan = JSON.parse(readFileSync(process.env.FAKE_PNPM_PLAN, "utf8"));
const log = process.env.FAKE_PNPM_CALLS;
const pkg = basename(process.cwd());
const before = readFileSync(log, "utf8").split("\\n").filter((line) => line === pkg).length;
appendFileSync(log, pkg + "\\n");
appendFileSync(process.env.FAKE_PNPM_ARGV, pkg + " :: " + process.argv.slice(2).join(" ") + "\\n");
const steps = plan[pkg] || [{ status: 0, out: "no plan" }];
const step = steps[Math.min(before, steps.length - 1)];
writeSync(1, step.out + "\\n");
process.exit(step.status);
`;

/**
 * The `git` the script finds on PATH: release-tags.mjs asks the remote which
 * commit main is at only when main moved, and the answer has to be fixed here,
 * never the real remote's.
 */
export const REMOTE_HEAD = "0123456789abcdef0123456789abcdef01234567";
const FAKE_GIT = `#!/usr/bin/env node
if (process.argv[2] !== "ls-remote") process.exit(2);
// FAKE_GIT_STATUS plays a remote that cannot be read (128 is git's own fatal).
if (process.env.FAKE_GIT_STATUS) process.exit(Number(process.env.FAKE_GIT_STATUS));
process.stdout.write("${REMOTE_HEAD}\\trefs/heads/main\\n");
`;

function workspace(packages) {
  const root = mkdtempSync(join(tmpdir(), "release-tags-selftest-"));
  const bin = join(root, "bin");
  mkdirSync(bin);
  // Pins the shim to CommonJS whatever the surrounding tree says.
  writeFileSync(join(bin, "package.json"), '{"type":"commonjs"}\n');
  writeFileSync(join(bin, "pnpm"), FAKE_PNPM);
  chmodSync(join(bin, "pnpm"), 0o755);
  writeFileSync(join(bin, "git"), FAKE_GIT);
  chmodSync(join(bin, "git"), 0o755);

  // The DIRECTORY name is the package identity here, exactly as in the release
  // job: `--tag-format "$(basename $dir)-v..."`, because payments ships nested.
  const dirs = packages.map((pkg) => {
    const dir = join(root, pkg);
    mkdirSync(dir);
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: `@selftest/${pkg}`, version: "1.0.0" }));
    return dir;
  });
  return { root, bin, dirs };
}

/**
 * Runs the real scripts/release-tags.mjs over a scripted semantic-release.
 * `extra` adds to the script's environment (FAKE_GIT_STATUS, for one).
 */
export function releaseTags(packages, plan, extra = {}) {
  const { root, bin, dirs } = workspace(packages);
  const calls = join(root, "calls.log");
  const planFile = join(root, "plan.json");
  const summary = join(root, "summary.md");
  const argv = join(root, "argv.log");
  // The runner's step-to-step channel: release-tags.mjs writes the packages it
  // could not tag here, and the alert step reads them.
  const handoff = join(root, "github.env");
  for (const file of [calls, summary, argv, handoff]) writeFileSync(file, "");
  writeFileSync(planFile, JSON.stringify(plan));

  const result = spawnSync(process.execPath, [RELEASE_TAGS], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      PUBLISH_DIRS: dirs.join(" "),
      FAKE_PNPM_PLAN: planFile,
      FAKE_PNPM_CALLS: calls,
      FAKE_PNPM_ARGV: argv,
      GITHUB_STEP_SUMMARY: summary,
      GITHUB_ENV: handoff,
      ...extra,
    },
  });

  const logged = readFileSync(calls, "utf8").split("\n").filter(Boolean);
  return {
    status: result.status,
    output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
    summary: readFileSync(summary, "utf8"),
    handoff: readFileSync(handoff, "utf8"),
    argv: readFileSync(argv, "utf8").split("\n").filter(Boolean),
    order: logged,
    attempts: (pkg) => logged.filter((line) => line === pkg).length,
  };
}
