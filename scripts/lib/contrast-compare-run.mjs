// The run of `scripts/contrast-compare.mjs`: which files it reads, who reads
// them, and what is said of each file nobody finished. The browsers, the
// bundles and the server are handed in, so a selftest can stand in for them.
import { createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { nothingRead, storyOf } from "./contrast-compare-file.mjs";
import { readOptions } from "./contrast-compare-options.mjs";
import { flatPalette, movedColours, report } from "./contrast-compare-report.mjs";
import { storyFiles } from "./contrast-compare-trees.mjs";

const unopened = ({ platform, file }, why, more = {}) => ({ list: "unread", platform, story: storyOf(file, "*"), state: "all", why, ...more });

/** The files both trees have, those of each side to bundle, and a finding for each file only one has. */
export function jobsOf({ platforms, only }, trees, onFinding) {
  const wrong = only.filter((part) => !trees.some((tree) => platforms.some((platform) => storyFiles(tree, platform, [part]).length > 0)));
  if (wrong.length > 0) throw new Error(`--only: no story file matches ${wrong.join(", ")}`);
  const bundles = platforms.flatMap((platform) => trees.map((tree, i) => ({ tree, platform, side: "AB"[i], files: storyFiles(tree, platform, only) })));
  const jobs = platforms.flatMap((platform) => {
    const [a, b] = bundles.filter((one) => one.platform === platform).map(({ files }) => new Set(files));
    for (const file of a.symmetricDifference(b)) onFinding(unopened({ platform, file }, `the file is on ${a.has(file) ? "A" : "B"} only`));
    return [...a.intersection(b)].map((file) => ({ platform, file }));
  });
  if (jobs.length === 0) throw new Error("no story file is on both trees");
  return { jobs, bundles };
}

/**
 * Hands the files to the browsers. Each file ends finished, or in a finding: a
 * browser that dies names the file it held, and what is left when none starts
 * is named file by file.
 */
export async function readAll(jobs, { workers, start, onFinding, progress = () => undefined }) {
  const count = nothingRead();
  const queue = [...jobs];
  const unfinished = new Set(jobs);
  let palettes = null;
  let lastEnd = "none was started";
  const lane = () =>
    new Promise((done) => {
      const child = start();
      let holding = null;
      let over = false;
      const next = () => {
        holding = queue.shift() ?? null;
        child.send(holding && { ...holding, palettes: palettes === null });
      };
      child.on("message", ({ kind, value }) => {
        if (kind === "finding") return onFinding(value);
        if (kind === "palettes") return void (palettes ??= value);
        if (kind === "done") {
          for (const key of Object.keys(count)) count[key] += value[key];
          unfinished.delete(holding);
          progress(jobs.length - unfinished.size, count);
        }
        return next();
      });
      const end = (how) => {
        if (over) return;
        over = true;
        lastEnd = how;
        if (!holding) return done();
        unfinished.delete(holding);
        onFinding(unopened(holding, `the browser stopped (${how})`, { fault: true }));
        return done(queue.length > 0 ? lane() : undefined);
      };
      child.on("exit", (code, signal) => end(code ?? signal));
      child.on("error", (error) => end(error.message));
    });
  await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, lane));
  for (const job of unfinished) onFinding(unopened(job, `no browser was left to read it (${lastEnd})`, { fault: true }));
  return { count, palettes };
}

async function compare(argv, { openTree, bundle, serve, start, say }) {
  const started = Date.now();
  const options = readOptions(argv);
  mkdirSync(options.out, { recursive: true });
  const trees = [options.a, options.b].map((input) => openTree(input, options.out));
  const findings = [];
  const log = createWriteStream(join(options.out, "findings.ndjson"));
  const onFinding = (finding) => {
    findings.push(finding);
    log.write(`${JSON.stringify(finding)}\n`);
  };
  const { jobs, bundles } = jobsOf(options, trees, onFinding);
  for (const platform of options.platforms) {
    const sides = bundles.filter((one) => one.platform === platform);
    await Promise.all(sides.map(({ tree, side, files }) => bundle(tree, platform, files, join(options.out, side, platform))));
  }
  const server = await serve(options.out);
  const progress = (done, { scenes }) => process.stderr.write(`\r${done}/${jobs.length} files, ${scenes} scenes `);
  const reading = readAll(jobs, { workers: options.workers, start: () => start(options, server.url), onFinding, progress });
  const { count, palettes } = await reading.finally(() => {
    server.close();
    return new Promise((written) => log.end(written));
  });
  const moved = palettes && palettes.flatMap(({ theme, a, b }) => movedColours(flatPalette(a), flatPalette(b), theme));
  const { lines, failed } = report({ findings, moved, known: options.known, count });
  const head = `A ${trees[0].name}\nB ${trees[1].name}\n${options.themes.length} themes, ${jobs.length} files, ${Math.round((Date.now() - started) / 1000)} s`;
  const whole = [head, "", ...lines].join("\n");
  writeFileSync(join(options.out, "report.txt"), `${whole}\n`);
  say(`\n${whole}\nEvery finding: ${join(options.out, "findings.ndjson")}`);
  if (count.stories === 0) throw new Error("no story was read");
  return failed ? 1 : 0;
}

/** The whole command: its exit code, 2 when the run itself could not be made. */
export async function main(argv, parts) {
  try {
    return await compare(argv, parts);
  } catch (error) {
    parts.complain(error.message);
    return 2;
  }
}
