#!/usr/bin/env node
// One browser of `scripts/contrast-compare.mjs`, which starts it: it is handed
// story files and hands back what it read. Not to be run by hand.
import { createRequire } from "node:module";
import { join } from "node:path";

import { readFile } from "./lib/contrast-compare-file.mjs";
import { openSide } from "./lib/contrast-compare-visit.mjs";

const options = JSON.parse(process.argv[2]);
const { chromium } = createRequire(join(options.root, "packages/ui/package.json"))("playwright");
const send = (kind, value) => process.send({ kind, value });

const browser = await chromium.launch({
  executablePath: options.browser || undefined,
  // Nothing a story asks the network for is there on either side, nor through a proxy of the machine.
  args: ["--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1", "--force-color-profile=srgb", "--disable-lcd-text", "--disable-gpu-vsync", "--disable-frame-rate-limit"],
});

/** A fresh context a side, so that nothing a file stored reaches the next. */
async function open(platform) {
  const contexts = await Promise.all(["A", "B"].map(() => browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "no-preference", permissions: ["clipboard-read", "clipboard-write"] })));
  const close = () => Promise.all(contexts.map((context) => context.close()));
  try {
    return { sides: await Promise.all(contexts.map((context, i) => openSide(context, `${options.url}/${"AB"[i]}/${platform}/`))), close };
  } catch (error) {
    await close();
    throw error;
  }
}

process.on("message", async (job) => {
  if (job) return send("done", await readFile(job, { open, options, send }));
  await browser.close();
  process.exit(0);
});
send("ready");
