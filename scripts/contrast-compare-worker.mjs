#!/usr/bin/env node
// One browser of `scripts/contrast-compare.mjs`, which starts it: it is handed
// story files and hands back what it read. Not to be run by hand.
import { createRequire } from "node:module";
import { join } from "node:path";

import { openSide, Visit } from "./lib/contrast-compare-visit.mjs";

const options = JSON.parse(process.argv[2]);
const { chromium } = createRequire(join(options.root, "packages/ui/package.json"))("playwright");
const send = (kind, value) => process.send({ kind, value });

const browser = await chromium.launch({
  executablePath: options.browser || undefined,
  // Nothing a story asks the network for is there on either side, nor through a proxy of the machine.
  args: ["--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1", "--force-color-profile=srgb", "--disable-lcd-text", "--disable-gpu-vsync", "--disable-frame-rate-limit"],
});

/** The palette of every theme on both sides, read once a run. */
const palettes = (sides) =>
  Promise.all(
    options.themes.map(async (theme) => {
      const [a, b] = await Promise.all(sides.map((side) => side.call("palette", theme)));
      return { theme: theme.name, a, b };
    }),
  );

async function readFile(job) {
  const { platform, file } = job;
  const count = { stories: 0, scenes: 0, painted: 0, pictured: 0, late: 0, sameControl: 0 };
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
  };
  const contexts = await Promise.all(["A", "B"].map(() => browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "no-preference", permissions: ["clipboard-read", "clipboard-write"] })));
  try {
    const sides = await Promise.all(contexts.map((context, i) => openSide(context, `${options.url}/${"AB"[i]}/${platform}/`)));
    const [a, b] = await Promise.all(sides.map((side) => side.call("names", file)));
    const only = [...a.filter((name) => !b.includes(name)).map((name) => [name, "A"]), ...b.filter((name) => !a.includes(name)).map((name) => [name, "B"])];
    for (const [name, side] of only) sink.unread({ scene: name, state: "rest", why: `the story is on ${side} only` });
    if (job.first) send("palettes", await palettes(sides));
    const visit = new Visit({ sides, themes: options.themes, states: options.states, clicked: new Set(), sink });
    for (const name of a.filter((one) => b.includes(one))) {
      count.stories += 1;
      try {
        await visit.run(file, name);
      } catch (error) {
        sink.unread({ scene: name, state: "all", why: `the reader stopped: ${String(error.message).split("\n")[0]}` });
      }
    }
  } catch (error) {
    sink.unread({ scene: "*", state: "all", why: `the file did not open: ${String(error.message).split("\n")[0]}` });
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
  return count;
}

process.on("message", async (job) => {
  if (job) return send("done", await readFile(job));
  await browser.close();
  process.exit(0);
});
send("ready");
