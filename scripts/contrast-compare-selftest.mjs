#!/usr/bin/env node
/**
 * Proves the rules of scripts/contrast-compare.mjs with no browser: what a
 * change of contrast is worth, how the ground is read from a picture, which
 * stories a tree gives, and what the report may never leave out.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { deflateSync } from "node:zlib";

import { decode, readItems } from "./lib/contrast-compare-pixels.mjs";
import { flatPalette, movedColours, report } from "./lib/contrast-compare-report.mjs";
import { openTree, storyFiles } from "./lib/contrast-compare-trees.mjs";
import { judge, minimumFor, onlyColour, paintedDifferences, ratio, statedReasons, verdict } from "./lib/contrast-compare-verdict.mjs";

const LABEL = "[contrast-compare selftest]";
let failures = 0;
function same(what, got, expected) {
  const [one, other] = [JSON.stringify(got), JSON.stringify(expected)];
  if (one === other) return;
  failures += 1;
  console.error(`${LABEL} FAIL: ${what}\n    got ${one}\n    expected ${other}`);
}

// ── What a contrast is worth ────────────────────────────────────────────────
const [WHITE, BLACK, GREY] = [[255, 255, 255], [0, 0, 0], [118, 118, 118]];
same("black on white reads 21", ratio(BLACK, WHITE).toFixed(2), "21.00");
same("#767676 on white reads 4.54", ratio(GREY, WHITE).toFixed(2), "4.54");

same("B lower and under the number fails", verdict(4.3, 4.1, 4.5), "below-min");
same("B lower from over the number to under it fails", verdict(4.6, 4.4, 4.5), "below-min");
same("B lower fails when A held the number, though B still holds it", verdict(9, 5, 4.5), "lost-headroom");
same("B exactly at the number is not under it", verdict(5, 4.5, 4.5), "lost-headroom");
same("B higher passes, even under the number", verdict(2, 3, 4.5), "ok");
same("a step within the tolerance is the same reading", verdict(4.6, 4.585, 4.5), "ok");
same("a step past the tolerance is not", verdict(4.6, 4.57, 4.5), "lost-headroom");

same("text is held to 4.5", minimumFor({ kind: "text" }), 4.5);
same("large text is held to 3", minimumFor({ kind: "text", large: true }), 3);
same("a mark is held to 3", minimumFor({ kind: "edge" }), 3);
same("a theme's own number wins", minimumFor({ kind: "text" }, { text: 7 }), 7);

// ── A colour, or another way of painting ────────────────────────────────────
same("another fill is a colour", onlyColour("background", "rgb(1, 2, 3)", "rgb(4, 5, 6)"), true);
same("another alpha of a fill is not", onlyColour("background", "rgba(1, 2, 3, 0.1)", "rgba(1, 2, 3, 0.2)"), false);
same("opacity is not", onlyColour("opacity", "0.55", "0.75"), false);
same("a gradient is not, even with other stops", onlyColour("gradient", "linear-gradient(rgb(1, 2, 3), rgb(4, 5, 6))", "linear-gradient(rgb(1, 2, 3), rgb(4, 5, 7))"), false);
same("a shadow of another colour is a colour", onlyColour("shadow", "rgb(1, 2, 3) 0px 1px 2px", "rgb(9, 2, 3) 0px 1px 2px"), true);
same("a shadow of another size is not", onlyColour("shadow", "rgb(1, 2, 3) 0px 1px 2px", "rgb(1, 2, 3) 0px 1px 9px"), false);
same("paint one side lacks is not", onlyColour("background", undefined, "rgb(1, 2, 3)"), false);

const row = (at, name, paint) => ({ at, tag: "span", name, paint });
same("two equal scenes differ in nothing", paintedDifferences([row("0", "Save", { ink: "a" })], [row("0", "Save", { ink: "a" })]), []);
same(
  "an element moved in the tree is still compared with itself",
  paintedDifferences([row("0", "Save", { opacity: "0.55" })], [row("0.1", "Save", { opacity: "0.75" })]).map(({ property, a, b }) => [property, a, b]),
  [["opacity", "0.55", "0.75"]],
);

// ── Pictures ────────────────────────────────────────────────────────────────
/** A picture painted by a function of the point. */
function picture(width, height, paint) {
  const data = Buffer.alloc(width * height * 3);
  for (let at = 0; at < width * height; at += 1) data.set(paint(at % width, Math.floor(at / width)), at * 3);
  return { width, height, size: 3, data };
}

function png({ width, height, data }) {
  const chunk = (type, body) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(body.length);
    return Buffer.concat([length, Buffer.from(type), body, Buffer.alloc(4)]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2], 8);
  // Every row is written with the "up" filter: the difference from the row above.
  const rows = Array.from({ length: height }, (_, y) => {
    const line = Buffer.alloc(width * 3 + 1, 2);
    for (let x = 0; x < width * 3; x += 1) line[x + 1] = data[y * width * 3 + x] - (y > 0 ? data[(y - 1) * width * 3 + x] : 0);
    return line;
  });
  return Buffer.concat([Buffer.alloc(8), chunk("IHDR", head), chunk("IDAT", deflateSync(Buffer.concat(rows)))]);
}

const BOX = [10, 10, 20, 10];
const inside = (x, y) => x >= 10 && x < 30 && y >= 10 && y < 20;
const LETTER = (x, y) => inside(x, y) && x % 4 === 0;
const drawn = picture(40, 30, (x, y) => [x * 3, y * 5, 7]);
same("a picture is decoded to the pixels it was made of", decode(png(drawn)).data.equals(drawn.data), true);

/** A word of one ink on a chip of one fill, on a white page. */
function scene(ink, fill, more = {}) {
  const bare = picture(40, 30, (x, y) => (inside(x, y) ? fill : WHITE));
  const shots = { full: picture(40, 30, (x, y) => (LETTER(x, y) ? ink : inside(x, y) ? fill : WHITE)), noWords: bare, noIcons: bare };
  const word = { at: "0", tag: "span", name: "New", kind: "text", rect: BOX, ink: [...ink, 1], opacity: 1, under: [0, 0, 0, 0], ...more };
  return readItems([word, { at: "0", tag: "span", name: "New", kind: "mark", rect: BOX, sides: ["Top", "Bottom"] }], shots);
}

const [readable, chip] = scene(WHITE, [70, 70, 70]);
same("a word is read on the fill it stands on, not on the page", [readable.ground, readable.ratio.toFixed(1)], ["#464646", "9.4"]);
same("a fill is read against what is around it", [chip.ink, chip.ground], ["#464646", "#ffffff"]);
const faint = scene(BLACK, WHITE, { opacity: 0.5 })[0];
same("the opacity a word fades by counts", faint.ink, "#808080");
const gone = readItems([{ at: "0", kind: "text", rect: BOX, ink: [0, 0, 0, 1], opacity: 1, under: [0, 0, 0, 0] }], { full: drawn, noWords: drawn })[0];
same("a word no pixel shows is said to be unread", gone.problem, "no pixel shows it");

// ── Two scenes judged ───────────────────────────────────────────────────────
const verdicts = (a, b, declared) => judge(a, b, declared).judged.map((one) => [one.kind, one.verdict]);
same("equal scenes give nothing to judge", verdicts(scene(WHITE, GREY), scene(WHITE, GREY)), []);
same("a word that falls under the number is named", verdicts(scene(WHITE, GREY), scene(WHITE, [130, 130, 130]))[0], ["text", "below-min"]);
same("a word that falls but holds is named", verdicts(scene(WHITE, [70, 70, 70]), scene(WHITE, GREY))[0], ["text", "lost-headroom"]);
same("the declared number decides", verdicts(scene(WHITE, [70, 70, 70]), scene(WHITE, GREY), { text: 7 })[0], ["text", "below-min"]);
same("a word only A has is one-sided", judge(scene(WHITE, GREY), scene(WHITE, GREY).slice(1)).oneSided.map(({ kind, side }) => [kind, side]), [["text", "A"]]);
same("a word only one side could be read on is unread", judge(scene(WHITE, GREY), [{ ...scene(WHITE, GREY)[0], problem: "no pixel shows it" }]).unread.length, 1);

// ── The report ──────────────────────────────────────────────────────────────
const place = { platform: "web", story: "components/form/Button/Button › Solid", state: "rest", theme: "light" };
const count = { stories: 1, scenes: 1, painted: 1, pictured: 1, late: 0, sameControl: 0 };
const contrast = (a, b) => ({ ...place, ...judge(scene(WHITE, a), scene(WHITE, b)).judged[0], list: "contrast" });
const run = (findings, known = []) => report({ findings, moved: [], known, count });
const opacity = { ...place, list: "painted", tag: "div", property: "opacity", a: "0.55", b: "0.75", colourOnly: false };
const threw = { ...place, list: "unread", why: "threw on B: no" };
same("nothing found passes", run([]).failed, false);
same("a contrast that rose passes", run([contrast(GREY, [70, 70, 70])]).failed, false);
same("a contrast that fell fails", run([contrast([70, 70, 70], GREY)]).failed, true);
same("a contrast that fell under the number fails", run([contrast(GREY, [130, 130, 130])]).failed, true);
same("another way of painting fails until its reason is stated", [run([opacity]).failed, run([opacity], [{ what: "*opacity*", reason: "a dimmed row reads" }]).failed], [true, false]);
same("a story that threw fails until its reason is stated", [run([threw]).failed, run([threw], [{ story: "*Solid", reason: "needs a map" }]).failed], [true, false]);
same("a reason cannot excuse a contrast that fell", run([contrast([70, 70, 70], GREY)], [{ story: "*", reason: "no" }]).failed, true);
same("a finding that is only a colour is counted, not listed", run([{ ...opacity, colourOnly: true }]).failed, false);
same("a reason for another story excuses nothing", run([threw], [{ story: "*Ghost", reason: "no" }]).failed, true);
let refused = false;
try {
  statedReasons([{ story: "*", reason: " " }]);
} catch {
  refused = true;
}
same("a stated finding needs a reason", refused, true);

const themeA = flatPalette({ background: { default: "#fff" }, primary: { main: "#6366f1", light: "rgb(130, 132, 243)" }, mode: "light" });
const themeB = flatPalette({ background: { default: "#ffffff" }, primary: { main: "#5f61e7", light: "#8284f3", hover: "#4547a8" }, mode: "light" });
same("only a colour that moves is listed, however it is written", movedColours(themeA, themeB, "light"), ["  light primary.main: #6366f1 to #5f61e7, contrast 4.47 to 4.83"]);

// ── The trees ───────────────────────────────────────────────────────────────
const dir = mkdtempSync(join(tmpdir(), "contrast-compare-"));
const put = (path, text = "") => {
  mkdirSync(dirname(join(dir, "packages/ui", path)), { recursive: true });
  writeFileSync(join(dir, "packages/ui", path), text);
};
for (const name of ["form/Button/Button", "form/Button/Button.native", "form/ButtonGroup/ButtonGroup", "layout/Box/Box"]) put(`src/components/${name}.stories.tsx`);
put("entries.native.json", JSON.stringify({ button: "src/components/form/Button/index.native.ts" }));
const tree = openTree(dir, {});
const files = (platform, only = []) => storyFiles(tree, platform, only).map((file) => file.split("/").at(-1).replace(".stories.tsx", ""));
same("the web reads every story but the native ones", files("web"), ["Button", "ButtonGroup", "Box"]);
same("native reads its own stories and those of a folder with a native entry", files("native"), ["Button.native", "Button"]);
same("one folder is not its longer-named neighbour", files("web", ["form/Button"]), ["Button"]);
rmSync(dir, { recursive: true });

if (failures > 0) process.exit(1);
console.log(`${LABEL} ok`);
