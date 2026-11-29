// The harness scripts/publish-selftest.mjs runs scripts/publish.mjs in: a temp
// workspace, and an npm on PATH that replays a scripted plan and records every
// call. Its own module so the self-test keeps room under the 400-line gate.
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLISH = join(HERE, "publish.mjs");

/**
 * The npm the script under test will find on PATH.
 *
 * CommonJS and extensionless on purpose: it has to be spawnable as the bare word
 * `npm`, which is how publish.mjs invokes it. It identifies the package from the
 * cwd npm was given (publish.mjs runs each publish inside the package directory),
 * appends that name to a call log, and replays the plan entry for this attempt —
 * the LAST entry repeats, so a plan of one failing step keeps failing however
 * often it is retried. That is what makes "was it retried?" answerable.
 *
 * A step's optional `pad` prefixes that many lines of chatter, which is how a
 * case can be about the SIZE of npm's output rather than its wording. It writes
 * with `writeSync` rather than `process.stdout.write`, because writes to a pipe
 * are async and `process.exit` does not flush them — at these sizes the shim
 * would silently drop most of its own output and the case would prove nothing.
 */
const FAKE_NPM = `#!/usr/bin/env node
const { appendFileSync, readFileSync, writeSync } = require("node:fs");
const plan = JSON.parse(readFileSync(process.env.FAKE_NPM_PLAN, "utf8"));
const log = process.env.FAKE_NPM_CALLS;
const { name } = JSON.parse(readFileSync("package.json", "utf8"));
const args = process.argv.slice(2);
if (args[0] === "view") {
  // npm view <name>@<version> version: publish.mjs asking before it uploads.
  // Kept out of the call and argv logs, which count upload attempts. A registry
  // entry is the versions npm serves, or one scripted { status, stdout, stderr }.
  // Every answer carries the stderr warning npm prints in cd.yml (job 141355363296).
  appendFileSync(process.env.FAKE_NPM_VIEWS, args[1] + "\\n");
  writeSync(2, 'npm warn Unknown user config "always-auth". This will stop working in the next major version of npm.\\n');
  const at = args[1].lastIndexOf("@");
  const entry = JSON.parse(readFileSync(process.env.FAKE_NPM_REGISTRY, "utf8"))[args[1].slice(0, at)] || [];
  const answer = Array.isArray(entry)
    ? entry.includes(args[1].slice(at + 1))
      ? { status: 0, stdout: args[1].slice(at + 1) + "\\n" }
      : { status: 1, stderr: "npm error code E404\\nnpm error 404 No match found for version\\n" }
    : entry;
  if (answer.stdout) writeSync(1, answer.stdout);
  if (answer.stderr) writeSync(2, answer.stderr);
  process.exit(answer.status);
}
const before = readFileSync(log, "utf8").split("\\n").filter((line) => line === name).length;
appendFileSync(log, name + "\\n");
appendFileSync(process.env.FAKE_NPM_ARGV, args.join(" ") + "\\n");
const steps = plan[name] || [];
const step = steps[Math.min(before, steps.length - 1)];
if (step.pad) writeSync(1, "npm verbose padding for the buffer case\\n".repeat(step.pad));
writeSync(1, step.out + "\\n");
process.exit(step.status);
`;

function workspace(packages) {
  const root = mkdtempSync(join(tmpdir(), "publish-selftest-"));
  const bin = join(root, "bin");
  mkdirSync(bin);
  // Pins the shim to CommonJS whatever the surrounding tree says.
  writeFileSync(join(bin, "package.json"), '{"type":"commonjs"}\n');
  writeFileSync(join(bin, "npm"), FAKE_NPM);
  chmodSync(join(bin, "npm"), 0o755);

  const dirs = packages.map((pkg) => {
    const dir = join(root, pkg.name.replace(/[@/]/g, "_"));
    mkdirSync(dir);
    writeFileSync(join(dir, "package.json"), JSON.stringify({ version: "1.0.0", ...pkg }));
    return dir;
  });
  return { root, bin, dirs };
}

/**
 * Runs the real scripts/publish.mjs over a scripted registry.
 *
 * `registry` maps a name to the versions `npm view` finds (none by default, so
 * every upload is attempted) or to one scripted `{ status, stdout, stderr }`;
 * `extra` adds handed-over variables such as FIRST_PUBLISHED, which is
 * otherwise pinned empty so the runner's never leaks in.
 */
export function release(packages, plan, branch = "", { registry = {}, extra = {} } = {}) {
  const { root, bin, dirs } = workspace(packages);
  const calls = join(root, "calls.log");
  const planFile = join(root, "plan.json");
  const summary = join(root, "summary.md");
  const argv = join(root, "argv.log");
  const views = join(root, "views.log");
  const registryFile = join(root, "registry.json");
  writeFileSync(registryFile, JSON.stringify(registry));
  // The runner's step-to-step channel. publish.mjs writes the names it did not
  // get onto the registry here, and the tag check in the next step reads them.
  const handoff = join(root, "github.env");
  for (const file of [calls, summary, argv, handoff, views]) writeFileSync(file, "");
  writeFileSync(planFile, JSON.stringify(plan));

  const result = spawnSync(process.execPath, [PUBLISH], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      PUBLISH_DIRS: dirs.join(" "),
      FAKE_NPM_PLAN: planFile,
      FAKE_NPM_CALLS: calls,
      FAKE_NPM_ARGV: argv,
      FAKE_NPM_VIEWS: views,
      FAKE_NPM_REGISTRY: registryFile,
      GITHUB_STEP_SUMMARY: summary,
      GITHUB_ENV: handoff,
      // The branch cd.yml checked out. Pinned per case so the runner's own never leaks in.
      RELEASE_BRANCH: branch,
      FIRST_PUBLISHED: "",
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
    views: readFileSync(views, "utf8").split("\n").filter(Boolean),
    attempts: (name) => logged.filter((line) => line === name).length,
  };
}
