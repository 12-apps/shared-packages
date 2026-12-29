#!/usr/bin/env node
// One browser of `scripts/contrast-compare.mjs` or, with `hold`, of
// `scripts/contrast-gate.mjs`, which starts it: it is handed story files (all of a component's, to hold it) and hands back what it read. Not to be run by hand.
import { createRequire } from "node:module";
import { join } from "node:path";

import { openSide, Visit } from "./lib/contrast-compare-visit.mjs";
import { Hold } from "./lib/contrast-gate-visit.mjs";

const options = JSON.parse(process.argv[2]);
const { chromium } = createRequire(join(options.root, "packages/ui/package.json"))("playwright");
const SIDES = options.hold ? ["A"] : ["A", "B"];
const send = (kind, value) => process.send({ kind, value });

const browser = await chromium.launch({
  executablePath: options.browser || undefined,
  // Nothing a story asks the network for is there on either side, nor through a proxy of the machine.
  args: ["--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1", "--force-color-profile=srgb", "--disable-lcd-text"],
});

/** The palette of every theme on both sides, read once a run. */
const palettes = (sides) =>
  Promise.all(
    options.themes.map(async (theme) => {
      const [a, b] = await Promise.all(sides.map((side) => side.call("palette", theme)));
      return { theme: theme.name, a, b };
    }),
  );

async function readJob(job) {
  const { platform } = job;
  let { file } = job;
  const count = { stories: 0, scenes: 0, painted: 0, pictured: 0, late: 0, sameControl: 0, held: 0, covered: 0, photo: 0, repeated: 0 };
  const label = ({ scene, ...finding }) => send("finding", { platform, story: `${file.replace(/\.stories\.tsx$/, "")} › ${scene}`, ...finding });
  const sink = {
    scene: (_, painted) => {
      count.scenes += 1;
      count.painted += painted;
    },
    pictured: () => void (count.pictured += 1),
    late: () => void (count.late += 1),
    sameControl: () => void (count.sameControl += 1),
    unread: (finding) => label({ list: "unread", ...finding }),
    painted: (finding) => label({ list: "painted", ...finding }),
    contrast: (finding) => label({ list: "contrast", ...finding }),
    repeated: () => void (count.repeated += 1),
    covered: (words) => void (count.covered += words),
    photo: (words) => void (count.photo += words),
    held: (finding) => {
      count.held += 1;
      if (finding.verdict !== "ok") label({ list: "held", ...finding });
    },
  };
  const unopened = (error) => sink.unread({ scene: "*", state: "all", why: `the file did not open: ${String(error.message).split("\n")[0]}` });
  const contexts = await Promise.all(SIDES.map(() => browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "UTC", locale: "en-US", reducedMotion: "no-preference", permissions: ["clipboard-read", "clipboard-write"] })));
  try {
    const sides = await Promise.all(contexts.map((context, i) => openSide(context, `${options.url}/${SIDES[i]}/${platform}/`)));
    const visit = new (options.hold ? Hold : Visit)({ sides, themes: options.themes, states: options.states, clicked: new Set(), sink });
    for (file of job.files ?? [job.file]) await readFile(job, file, sides, visit, sink, count).catch(unopened);
  } catch (error) {
    unopened(error);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
  return count;
}

async function readFile(job, file, sides, visit, sink, count) {
  const names = await Promise.all(sides.map((side) => side.call("names", file)));
  const shared = names[0].filter((name) => names.every((list) => list.includes(name)));
  const oneSided = names.flatMap((list, i) => list.filter((name) => !shared.includes(name)).map((name) => [name, SIDES[i]]));
  for (const [name, side] of oneSided) sink.unread({ scene: name, state: "rest", why: `the story is on ${side} only` });
  if (job.first && !options.hold) send("palettes", await palettes(sides));
  // By name when held: a control is clicked in the first story that shows it, wherever its file lists it.
  for (const name of options.hold ? shared.sort() : shared) {
    count.stories += 1;
    try {
      await visit.run(file, name);
    } catch (error) {
      sink.unread({ scene: name, state: "all", why: `the reader stopped: ${String(error.message).split("\n")[0]}` });
    }
  }
}

process.on("message", async (job) => {
  if (job) return send("done", await readJob(job));
  await browser.close();
  process.exit(0);
});
send("ready");
