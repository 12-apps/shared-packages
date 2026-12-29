// The run `scripts/contrast-compare.mjs` (two trees) and `scripts/contrast-gate.mjs`
// (one tree) share: the bundles, the server that hands them out and the browsers.
import { fork } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

import { bundle, storyFiles } from "./contrast-compare-trees.mjs";

const SIDES = "AB";

/** Serves each side's bundle, and nothing else, on this machine. */
export async function serve(out) {
  const server = createServer((request, response) => {
    const path = new URL(request.url, "http://local").pathname;
    if (path.endsWith("/")) {
      response.setHeader("content-type", "text/html; charset=utf-8");
      const css = existsSync(join(out, path, "stories.css")) ? '<link rel="stylesheet" href="stories.css">' : "";
      return response.end(`<!doctype html><html lang="en"><head>${css}</head><body><script src="stories.js"></script></body></html>`);
    }
    const file = /^\/[AB]\/(web|native)\/stories\.(js|css)$/.test(path) && join(out, path);
    if (!file) return response.writeHead(404).end();
    response.setHeader("content-type", path.endsWith(".js") ? "text/javascript; charset=utf-8" : "text/css");
    response.setHeader("cache-control", "max-age=86400");
    return response.end(readFileSync(file));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

/** The repo's own font for every family, so a word is as wide and as bold on one Linux as on another. */
export function pinFonts({ root, out }) {
  const file = join(out, "fonts.conf");
  const fonts = join(root, "packages/pdf/src/fonts");
  if (!existsSync(join(fonts, "NotoSans-Regular.ttf"))) throw new Error(`no font to draw the words with in ${fonts}`);
  writeFileSync(file, `<?xml version="1.0"?><fontconfig><dir>${fonts}</dir><cachedir>${join(out, "fonts")}</cachedir></fontconfig>`);
  return { ...process.env, FONTCONFIG_FILE: file };
}

const unopened = (platform, file, why) => ({ list: "unread", platform, story: `${file.replace(/\.stories\.tsx$/, "")} › *`, state: "all", why });

/** Bundles each tree and lists the files to read; a file only one of two trees has is a finding. */
export async function build(options, trees, onFinding) {
  const jobs = [];
  const graphs = {};
  for (const platform of options.platforms) {
    const lists = trees.map((tree) => storyFiles(tree, platform, options.only));
    const built = await Promise.all(trees.map((tree, i) => bundle(tree, platform, lists[i], { root: options.root, out: join(options.out, SIDES[i], platform) })));
    graphs[platform] = built[0].inputs;
    const files = [...new Set(lists.flat())].map((file) => [file, lists.map((list) => list.includes(file))]);
    jobs.push(...files.filter(([, has]) => has.every(Boolean)).map(([file]) => ({ platform, file })));
    files.filter(([, has]) => !has.every(Boolean)).forEach(([file, has]) => onFinding(unopened(platform, file, `the file is on ${SIDES[has.indexOf(true)]} only`)));
  }
  if (jobs.length === 0) throw new Error("no story file matches");
  jobs[0].first = true;
  return { jobs, graphs };
}

/** Hands the files to the browsers; a browser that dies names the file it held. */
export function readAll(jobs, options, url, onFinding, onRead = () => {}) {
  const count = { stories: 0, scenes: 0, painted: 0, pictured: 0, late: 0, sameControl: 0, held: 0, covered: 0, photo: 0, repeated: 0 };
  const queue = [...jobs];
  let finished = 0;
  const palettes = [];
  const env = pinFonts(options);
  const one = () =>
    new Promise((done) => {
      const { root, themes, states, browser, hold } = options;
      const child = fork(join(root, "scripts/contrast-compare-worker.mjs"), [JSON.stringify({ root, url, themes, states, browser, hold })], { env });
      let holding = null;
      let since = 0;
      const next = () => {
        holding = queue.shift() ?? null;
        since = Date.now();
        child.send(holding);
      };
      child.on("message", ({ kind, value }) => {
        if (kind === "finding") return onFinding(value, holding);
        if (kind === "palettes") return palettes.push(...value);
        if (kind === "done") {
          for (const key of Object.keys(count)) count[key] += value[key];
          finished += 1;
          onRead(holding, value, (Date.now() - since) / 1000);
          process.stderr.write(`\r${finished}/${jobs.length} read, ${count.stories} stories, ${count.scenes} scenes `);
        }
        return next();
      });
      child.on("exit", (code) => {
        if (!holding) return done();
        const { platform, file } = holding;
        onFinding(unopened(platform, file, `the browser stopped (${code})`), holding);
        return done(one());
      });
    });
  return Promise.all(Array.from({ length: Math.min(options.workers, jobs.length) }, one)).then(() => ({ count, palettes }));
}
