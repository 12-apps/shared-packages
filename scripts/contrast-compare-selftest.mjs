#!/usr/bin/env node
/**
 * Proves the rules of scripts/contrast-compare.mjs and scripts/contrast-gate.mjs
 * with no browser: what a change of contrast is worth, how the ground is read
 * from a picture, which stories a tree gives, what the report may never leave
 * out, and that the list of what fails today can only shrink.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { deflateSync } from "node:zlib";

import { groundOf, lit, mostOf, plainOf } from "./contrast-compare-page/layers.mjs";
import { decode, frameOf, readItems } from "./lib/contrast-compare-pixels.mjs";
import { flatPalette, movedColours, report } from "./lib/contrast-compare-report.mjs";
import { pinFonts } from "./lib/contrast-compare-run.mjs";
import { inPart, openTree, storyFiles } from "./lib/contrast-compare-trees.mjs";
import { judge, minimumFor, onlyColour, paintedDifferences, ratio, statedReasons, verdict } from "./lib/contrast-compare-verdict.mjs";
import { hold } from "./lib/contrast-gate-judge.mjs";
import { componentOf, editedComponents, evaluate, failuresOf, inReach, inThemes, lower, reached, shardOf, spread, swapped } from "./lib/contrast-gate-ledger.mjs";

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

// What a theme declares. The scripts hold no number of their own.
const DECLARED = { text: 4.5, large: 3, nonText: 3.5 };
const DECLARED_7 = { text: 7, large: 4.5, nonText: 3.5 };
same("each kind is held to its own declared number", [{ kind: "text" }, { kind: "text", large: true }, { kind: "edge" }].map((item) => minimumFor(item, DECLARED)), [4.5, 3, 3.5]);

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
/** A word that is held to a number: grey on `flat` by its styles, with its first columns over white in the picture. */
const UNDER = [70, 70, 70];
const steady = (columns, more = {}) => {
  const ground = (x) => (x < 10 + columns ? WHITE : UNDER);
  const bare = picture(40, 30, ground);
  const drawn = picture(40, 30, (x, y) => (inside(x, y) ? GREY : ground(x)));
  const ink = { ink: [...WHITE, 1], opacity: 1, under: [0, 0, 0, 0] };
  const item = { at: "0", kind: "text", rect: BOX, ...ink, inks: [ink], steady: true, stand: { flat: UNDER, on: "styles" }, ...more };
  const { ground: read, stated, on, ink: seenInk, problem } = readItems([item], { full: drawn, noWords: item.kind === "icon" ? drawn : bare, noIcons: bare })[0];
  return { read, stated: stated?.toFixed(1), on, ink: seenInk, problem };
};
const GRADIENT = { stand: { flat: null, on: "gradient" } };
same("a word is read on the ground its styles make, where most of the picture agrees", [steady(0), steady(9)].map(({ read, stated, on }) => [read, stated, on]), [["#464646", "9.4", "styles"], ["#464646", "9.4", "styles"]]);
same("two roundings of a colour are one", ["70, 71, 69", "72, 70, 70"].map((flat) => steady(0, { stand: { flat: flat.split(", ").map(Number), on: "" } }).stated !== undefined), [true, false]);
same("where the picture shows another ground, that one is held and nothing is stated", [steady(20), steady(11)].map(({ read, stated, on }) => [read, stated, on]), [["#ffffff", undefined, "styles"], ["#ffffff", undefined, "styles"]]);
same("on a gradient it is read on what nearly all of it has, else on the worst", [steady(2, GRADIENT), steady(3, GRADIENT)].map(({ read, stated, on }) => [read, stated, on]), [["#464646", undefined, "gradient"], ["#ffffff", undefined, "gradient"]]);
const SOFT = { ink: [...UNDER, 1], opacity: 1, under: [0, 0, 0, 0] };
const STRONG = { ...SOFT, ink: [...WHITE, 1] };
same("an icon is read by the strongest of its paints, whatever its edges were drawn as", [[SOFT, STRONG], [STRONG, SOFT]].map((inks) => steady(0, { kind: "icon", look: "fill", inks }).ink), ["#ffffff", "#ffffff"]);
same("an ink that no style states is read off the pixels", [steady(0, { measured: true }), steady(0, { kind: "icon", look: "fill", inks: null })].map(({ ink, stated, on }) => [ink, stated, on]), [["#767676", undefined, "styles"], ["#767676", undefined, "styles"]]);
const NOWHERE = { rect: [0, 0, 2, 1] };
same("a word no pixel shows is read by its styles; a gradient, an icon or an unstated ink cannot be", [NOWHERE, { ...NOWHERE, ...GRADIENT }, { ...NOWHERE, kind: "icon", look: "fill" }, { ...NOWHERE, measured: true }].map((more) => steady(0, more)).map(({ stated, problem }) => stated ?? problem), ["9.4", "no pixel shows it", "no pixel shows it", "no pixel shows it"]);
same("and both say what they stand on", [NOWHERE, { ...NOWHERE, ...GRADIENT }].map((more) => steady(0, more).on), ["styles", "gradient"]);
same("an icon is told by its paint, a word by its ink and its fading", [scene(WHITE, GREY, { look: "fill" })[0].look, scene(BLACK, WHITE, { opacity: 0.5 })[0].look], ["fill", "[[0,0,0,1],0.5]"]);
const veiled = scene(BLACK, WHITE, { veil: [255, 255, 255, 0.2] })[0];
same("a thin fill on a word thins its ink", veiled.ink, "#333333");
const faint = scene(BLACK, WHITE, { opacity: 0.5 })[0];
same("the opacity a word fades by counts", faint.ink, "#808080");
const gone = readItems([{ at: "0", kind: "text", rect: BOX, ink: [0, 0, 0, 1], opacity: 1, under: [0, 0, 0, 0] }], { full: drawn, noWords: drawn })[0];
same("a word no pixel shows is said to be unread", gone.problem, "no pixel shows it");

same("a frame holds every item, whole pixels, and stops at the page", frameOf([{ rect: [10.4, 5.6, 20, 10] }, { rect: [-4, 12, 8, 90] }], 40, 60), [0, 5, 31, 55]);
same("a frame takes the whole of a pixel an item only touches", frameOf([{ rect: [10.4, 5.6, 20.2, 10.1] }], 40, 60), [10, 5, 21, 11]);
same("a page with no item has no frame", frameOf([], 40, 60), null);
same("an item off the page has no frame", [frameOf([{ rect: [50, 5, 9, 9] }], 40, 60), frameOf([{ rect: [5, 70, 9, 9] }], 40, 60)], [null, null]);
const cut = (shot, [left, top, width, height]) => ({ ...picture(width, height, (x, y) => [...shot.data.subarray(((y + top) * shot.width + x + left) * 3).subarray(0, 3)]), left, top });
const whole = { full: picture(40, 30, (x, y) => (LETTER(x, y) ? WHITE : [70, 70, 70])), noWords: picture(40, 30, () => [70, 70, 70]) };
const part = Object.fromEntries(Object.entries(whole).map(([name, shot]) => [name, cut(shot, [8, 9, 24, 12])]));
const word = { at: "0", kind: "text", rect: BOX, ink: [...WHITE, 1], opacity: 1, under: [0, 0, 0, 0] };
same("a picture of a part of the page reads as the whole one", readItems([word], part), readItems([word], whole));
const dot = (x, y, shot) => readItems([{ at: "0", kind: "shape", rect: [x, y, 1, 1], ink: [0, 0, 0, 1], opacity: 1 }], { noIcons: shot })[0];
const corner = cut(drawn, [8, 9, 24, 12]);
same("a point of the part is that point of the page", [dot(8, 9, corner), dot(31, 20, corner)], [dot(8, 9, drawn), dot(31, 20, drawn)]);
same("a point outside the part is no pixel", [dot(7, 12, corner), dot(12, 8, corner), dot(32, 12, corner), dot(12, 21, corner)].map(({ problem }) => problem), Array(4).fill("outside the picture"));

// ── Two scenes judged ───────────────────────────────────────────────────────
const verdicts = (a, b, declared = DECLARED) => judge(a, b, declared).judged.map((one) => [one.kind, one.verdict]);
same("equal scenes give nothing to judge", verdicts(scene(WHITE, GREY), scene(WHITE, GREY)), []);
same("a word that falls under the number is named", verdicts(scene(WHITE, GREY), scene(WHITE, [130, 130, 130]))[0], ["text", "below-min"]);
same("a word that falls but holds is named", verdicts(scene(WHITE, [70, 70, 70]), scene(WHITE, GREY))[0], ["text", "lost-headroom"]);
same("the declared number decides", verdicts(scene(WHITE, [70, 70, 70]), scene(WHITE, GREY), DECLARED_7)[0], ["text", "below-min"]);
same("a word only A has is one-sided", judge(scene(WHITE, GREY), scene(WHITE, GREY).slice(1), DECLARED).oneSided.map(({ kind, side }) => [kind, side]), [["text", "A"]]);
same("a word only one side could be read on is unread", judge(scene(WHITE, GREY), [{ ...scene(WHITE, GREY)[0], problem: "no pixel shows it" }], DECLARED).unread.length, 1);

// ── The report ──────────────────────────────────────────────────────────────
const place = { platform: "web", story: "components/form/Button/Button › Solid", state: "rest", theme: "light" };
const count = { stories: 1, scenes: 1, painted: 1, pictured: 1, late: 0, sameControl: 0 };
const contrast = (a, b) => ({ ...place, ...judge(scene(WHITE, a), scene(WHITE, b), DECLARED).judged[0], list: "contrast" });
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

// ── Pictures, reading by reading ────────────────────────────────────────────
const [DARK, PALE] = [[70, 70, 70], [150, 150, 150]];
const HELD = { text: 4.5, large: 3, nonText: 3 };
const words = ({ problem, ink, ground }) => problem ?? `${ink} on ${ground}`;
const plainWord = { at: "0", tag: "span", name: "New", kind: "text", rect: BOX, ink: [...BLACK, 1], opacity: 1, under: [0, 0, 0, 0] };

/** A picture written with one PNG filter, in three or four bytes a pixel. */
function filtered({ width, height, data }, filter, size) {
  const at = (x, y, part) => (x < 0 || y < 0 ? 0 : part === 3 ? 200 : data[(y * width + x) * 3 + part]);
  const near = (a, b, c) => [a, b, c].reduce((best, one) => (Math.abs(a + b - c - one) < Math.abs(a + b - c - best) ? one : best));
  const guess = [() => 0, (a) => a, (a, b) => b, (a, b) => Math.floor((a + b) / 2), near][filter];
  const rows = Array.from({ length: height }, (_, y) => [
    filter,
    ...Array.from({ length: width * size }, (_unused, i) => {
      const [x, part] = [Math.floor(i / size), i % size];
      return (at(x, y, part) - guess(at(x - 1, y, part), at(x, y - 1, part), at(x - 1, y - 1, part)) + 256) % 256;
    }),
  ]);
  const file = png({ width, height, data });
  file[8 + 8 + 9] = size === 4 ? 6 : 2;
  const [start, body] = [file.subarray(0, 8 + 25), deflateSync(Buffer.from(rows.flat()))];
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length);
  head.write("IDAT", 4);
  return Buffer.concat([start, head, body, Buffer.alloc(4)]);
}
const busy = picture(9, 7, (x, y) => [(x * 37 + y * 91) % 256, (x * x * 13 + y * 5) % 256, (x * 7 + y * y * 29) % 256]);
const colours = ({ size, data }) => [...data].filter((_, i) => i % size < 3);
for (const filter of [0, 1, 2, 3, 4]) {
  same(`PNG filter ${filter} is undone, with and without alpha`, [3, 4].map((size) => String(colours(decode(filtered(busy, filter, size)))) === String([...busy.data])), [true, true]);
}

/** A word whose letters are one ink on a ground, both functions of the point. */
const wordOn = (ground, ink, more = {}) => {
  const shots = { full: picture(40, 30, (x, y) => (LETTER(x, y) ? ink(x, y) : ground(x, y))), noWords: picture(40, 30, ground) };
  return readItems([{ ...plainWord, ...more }], shots)[0];
};
same("a shade the eye cannot tell is no letter", words(wordOn(() => WHITE, () => [254, 254, 254])), "no pixel shows it");
same("a word half off the page is read on the half that shows", words(wordOn(() => WHITE, () => BLACK, { rect: [-10, 10, 30, 10] })), "#000000 on #ffffff");
same("a thin ink lets its ground through", words(wordOn(() => WHITE, () => PALE, { ink: [...BLACK, 0.5] })), "#808080 on #ffffff");
same("a group that does not fade adds nothing", words(wordOn(() => WHITE, () => PALE, { ink: [...BLACK, 0.5], under: [...BLACK, 1] })), "#808080 on #ffffff");
same("a group that hardly fades is not divided by nothing", words(wordOn(() => PALE, () => BLACK, { ink: [...BLACK, 0.5], opacity: 0.9995, under: [...WHITE, 1] })), "#808080 on #969696");
same("a fading group fades its word with it, over what is behind the group", words(wordOn(() => [127, 127, 127], () => BLACK, { opacity: 0.5, under: [254, 254, 254, 1] })), "#000000 on #7f7f7f");
same("and what its own fill adds to a thin ink", words(wordOn(() => [127, 127, 127], () => BLACK, { ink: [...BLACK, 0.5], opacity: 0.5, under: [254, 254, 254, 1] })), "#404040 on #7f7f7f");
same("a group's thin fill fades twice", words(wordOn(() => [64, 64, 64], () => BLACK, { opacity: 0.5, under: [...WHITE, 0.5] })), "#000000 on #404040");
same("a word is read on the worst of its grounds", words(wordOn((x) => (x < 20 ? DARK : GREY), () => WHITE, { ink: [...WHITE, 1] })), "#ffffff on #767676");
const stray = (x, y) => (x === 12 && y === 10 ? BLACK : x < 26 ? DARK : PALE);
same("an ink no style states is the strongest that is more than a stray pixel", words(wordOn(() => WHITE, stray, { measured: true })), "#464646 on #ffffff");
same("a word no pixel shows is read on the ground its styles make, where there is one", words(wordOn(() => WHITE, () => WHITE, { reckoned: PALE })), "#000000 on #969696");

/** Four pictures of one page, each hiding one kind more than the last. */
const layered = [BLACK, DARK, GREY, WHITE].map((last) => picture(40, 30, (x, y) => (LETTER(x, y) ? last : WHITE)));
const stack = { full: layered[0], noWords: layered[1], noIcons: layered[2], noPseudo: layered[3] };
const only = (kind, more = {}, shots = stack) => readItems([{ ...plainWord, kind, ...more }], shots)[0];
same("an icon and a pseudo-element are read off the pictures that show and hide them", [words(only("icon")), words(only("pseudo"))], ["#464646 on #767676", "#767676 on #ffffff"]);
same("an icon nothing shows is unread", words(only("icon", {}, { ...stack, noIcons: stack.noWords })), "no pixel shows it");
const onWhite = { noIcons: picture(40, 30, () => WHITE) };
same("a drawn shape fades by its opacity", words(only("shape", { opacity: 0.5 }, onWhite)), "#808080 on #ffffff");
const beyond = [[-9, 10, 4, 4], [10, -9, 4, 4], [38, 10, 9, 9], [10, 28, 9, 9]];
same("a shape or a line off the page is unread", beyond.flatMap((rect) => [only("shape", { rect }, onWhite), only("edge", { rect: rect.map((part) => part * 9), sides: ["Top"] }, onWhite)]).map(words), Array(8).fill("outside the picture"));

same("nor is a line whose own pixels are off it", words(only("edge", { rect: [10, -1, 20, 10], sides: ["Top"] }, onWhite)), "outside the picture");

/** An outline 2 wide that stands 4 off its box: page, line, gap, box. */
const ring = (page, gap, box) => ({
  noIcons: picture(60, 60, (x, y) => {
    const depth = Math.min(x - 20, y - 20, 39 - x, 39 - y);
    if (depth < -4) return page;
    if (depth < -2) return BLACK;
    return depth < 0 ? gap : box;
  }),
});
const outline = (...grounds) => words(only("outline", { rect: [20, 20, 20, 20], width: 2, offset: 4, sides: ["Top", "Right", "Bottom", "Left"] }, ring(...grounds)));
same("a line is read where it is drawn, against the neighbour it differs from most", [outline(DARK, WHITE, GREY), outline(WHITE, DARK, GREY)], ["#000000 on #ffffff", "#000000 on #ffffff"]);
const bordered = { noIcons: picture(40, 30, (x, y) => (!inside(x, y) ? WHITE : x === 10 || x === 29 || y === 10 || y === 19 ? BLACK : GREY)) };
same("a fill is read inside its own border", words(only("mark", { sides: ["Top", "Bottom"] }, bordered)), "#767676 on #ffffff");
const uneven = { noIcons: picture(40, 30, (x, y) => (!inside(x, y) ? WHITE : y === 10 ? BLACK : PALE)) };
same("one strong side does not speak for a weak line", words(only("edge", { sides: ["Top", "Bottom", "Left"] }, uneven)), "#969696 on #ffffff");
same("a reading keeps what the item is", [plainWord].map((item) => readItems([{ ...item, large: true, off: true }], { full: drawn, noWords: drawn })[0]).map(({ large, off, tag }) => [large, off, tag]), [[true, true, "span"]]);

// ── Pairs and reasons ───────────────────────────────────────────────────────
same("a word B raises, or lowers from under the number, is no failure", [verdict(3, 3.5, 4.5), verdict(4.6, 4.59, 4.5)], ["ok", "ok"]);
same("another alpha of an ink or of a border is a colour: the reading covers it", ["ink", "borderTop"].map((property) => onlyColour(property, "rgba(1, 2, 3, 0.1)", "rgba(1, 2, 3, 0.2)")), [true, true]);
const [leftOut, added] = [paintedDifferences([row("0", "Save", { ink: "a" })], []), paintedDifferences([], [row("0", "Save", { ink: "b" })])];
same("an element only one side paints is a difference", [leftOut, added].map(([one]) => [one.a, one.b, one.colourOnly]), [["a", undefined, false], [undefined, "b", false]]);
same("a word only B has is one-sided too", judge([], scene(WHITE, GREY).slice(0, 1), HELD).oneSided.map(({ kind, side }) => [kind, side]), [["text", "B"]]);
same("a contrast is said to two places", judge(scene(WHITE, DARK), scene(WHITE, GREY), HELD).judged[0].b, { ink: "#ffffff", ground: "#767676", ratio: 4.54 });
const hidden = (ink) => wordOn(() => WHITE, () => WHITE, { ink });
same("an unread word is the same on both sides only with the same ink", [[...BLACK, 1], [...GREY, 1]].map((ink) => judge([hidden([...BLACK, 1])], [hidden(ink)], HELD).unread.length), [0, 1]);
const throws = (entries) => {
  try {
    statedReasons(entries);
    return false;
  } catch {
    return true;
  }
};
same("a reason has to say what it is about", [throws([{ platform: "web", reason: "a photo" }]), throws([{ what: "*", reason: "a photo" }])], [true, false]);
const stated = statedReasons([{ story: "*Solid", what: "*opacity*", reason: "one" }, { story: "a.b", reason: "two" }]);
same("every field of an entry has to match, and a dot is a dot", [{ story: "x Solid", what: "ink" }, { story: "axb" }, { story: "x Solid", what: "an opacity" }].map(stated.reasonFor), [undefined, undefined, "one"]);
same("an entry nothing met is told", stated.unused().map(({ reason }) => reason), ["two"]);

// ── What the report says ────────────────────────────────────────────────────
const lineOf = (findings, part, known) => run(findings, known).lines.join("\n").split("\n").filter((line) => line.includes(part)).map((line) => line.trim());
const fell = contrast(DARK, GREY);
const other = { ...opacity, story: "components/layout/Box/Box › Flat" };
same("the same finding is told once, with its count and where", lineOf([fell, { ...fell, theme: "dark", state: "hover" }], "2x"), ["2x · rest, hover · light, dark · e.g. Button › Solid"]);
same("the most frequent comes first, by its folder", lineOf([other, opacity, opacity], "<div>"), ["web form/Button: <div> opacity: 0.55 to 0.75", "web layout/Box: <div> opacity: 0.55 to 0.75"]);
same("a finding of no theme is of every theme", lineOf([{ ...threw, theme: undefined }], "1x"), ["1x · rest · every theme · e.g. Button › Solid"]);
same("a disabled word is said to be", lineOf([{ ...fell, off: true }], "(disabled)").length, 1);
same("the run counts what it judged, and names a known entry nothing met", [lineOf([fell], "1 contrasts judged").length, lineOf([], "known entry not met", [{ story: "*Ghost", reason: "gone" }])], [1, ['known entry not met: {"story":"*Ghost","reason":"gone"}']]);
const palettes = [{ "primary.contrastText": "rgba(255, 255, 255, 0.5)" }, { "primary.contrastText": "#fff" }].map((text) => ({ "background.default": "#fff", "primary.main": "#000", ...text }));
same("an ink of a role is read on that role's fill, its alpha counted", movedColours(...palettes, "dark"), ["  dark primary.contrastText: rgba(255, 255, 255, 0.5) to #fff, contrast 5.28 to 21.00"]);
same("a name that is no colour is compared as it is written", movedColours({ mode: "light", "background.default": "#fff" }, { mode: "light", "background.default": "#fff" }, "light"), []);
// ── One tree held to what its theme declares ────────────────────────────────
const heldTo = (declared, ink, fill, more) => hold(scene(ink, fill, more), declared).filter(({ kind }) => kind === "text").map((one) => one.verdict);
same("a readable word passes", heldTo(DECLARED, WHITE, [70, 70, 70]), ["ok"]);
same("an unreadable word fails", heldTo(DECLARED, WHITE, [130, 130, 130]), ["fails"]);
same("the same word passes one theme and fails one that declares more", [heldTo(DECLARED, WHITE, GREY), heldTo(DECLARED_7, WHITE, GREY)], [["ok"], ["fails"]]);
same("a large word is held to the number for large ones", heldTo(DECLARED, WHITE, [130, 130, 130], { large: true }), ["ok"]);
same("a word within the tolerance of a pixel passes", heldTo({ ...DECLARED, text: 4.55 }, WHITE, GREY), ["ok"]);
same("a disabled word under the number is said to be off, not failing", heldTo(DECLARED, WHITE, [130, 130, 130], { off: true }), ["off"]);
same("a disabled word that reads is simply read", heldTo(DECLARED, WHITE, [70, 70, 70], { off: true }), ["ok"]);
same("a word no pixel shows is unread, never passed", hold([{ kind: "text", tag: "p", name: "New", look: "ink", on: "a gradient", problem: "no pixel shows it" }], DECLARED), [{ kind: "text", tag: "p", name: "New", look: "ink", on: "a gradient", verdict: "unread", why: "no pixel shows it" }]);
same("a reading says its colours, its contrast and its number", hold(scene(WHITE, GREY).slice(0, 1), DECLARED_7), [{ kind: "text", tag: "span", name: "New", look: "[[255,255,255,1],1]", on: "#767676", ink: "#ffffff", ground: "#767676", ratio: 4.54, minimum: 7, verdict: "fails" }]);
same("a contrast the styles state is said apart, to two places", hold([{ ...scene(WHITE, GREY)[0], stated: 4.5423 }], DECLARED)[0].stated, 4.54);

const ghost = steady(0, { rect: [0, 0, 2, 1], inks: [SOFT] });
same("a word the very colour of its ground reads 1 on it", [ghost.read, ghost.stated], ["#464646", "1.0"]);

const held = (state, ink, more = {}) => ({ list: "held", verdict: "fails", platform: "web", story: "components/form/Pill/Pill › Soft", theme: "light", state, kind: "text", tag: "span", name: "New", look: ink, on: "#ffffff", ink, ground: "#ffffff", ratio: 3.2, stated: 3.2, minimum: 4.5, ...more });
const linesOf = (...findings) => [...failuresOf(findings).keys()];
/** The lines with no hash: it is held by itself below. */
const plain = (...findings) => linesOf(...findings).map((line) => line.replace(/, set \w{8}$/, ""));
const PILL = "form/Pill web — light, rest";
same("a story file is of its component, on its platform", [componentOf({ platform: "web", file: "components/form/Pill/Pill.test" }), componentOf({ platform: "native", file: "form/Pill/Pill" })], ["form/Pill web", "form/Pill native"]);
same("a line names the component, the platform, the theme and the state, how many and the lowest", plain(held("rest", "#909090"), held("rest", "#808080", { stated: 2 })), [`${PILL} ×2, lowest 2.00`]);
same("two words of one ink on one ground are one failure, whatever they say and whichever story shows them", plain(held("rest", "#909090"), held("rest", "#909090", { name: "Old", story: "components/form/Pill/Pill.test › Solid" })), [`${PILL} ×1, lowest 3.20`]);
same("another ink, another ground and an icon are others", plain(held("rest", "#909090"), held("rest", "#919191"), held("rest", "#909090", { on: "#fefefe" }), held("rest", "#909090", { kind: "icon" })), [`${PILL} ×4, lowest 3.20`]);
same("the pixel that was read, which another font moves, makes no other failure", plain(held("rest", "#909090"), held("rest", "#909090", { ink: "#919293", ground: "#fdfdfd" })), [`${PILL} ×1, lowest 3.20`]);
same("what fails at rest is not said again hovered", plain(held("hover", "#909090"), held("rest", "#909090"), held("hover", "#a0a0a0")), [`${PILL} ×1, lowest 3.20`, "form/Pill web — light, hover ×1, lowest 3.20"]);
same("the states have one order, and every click is one state", plain(...["click B", "click A", "pressed", "focus", "hover"].map((state, i) => held(state, `#90909${i}`))).map((line) => line.split(", ")[1]), ["hover ×1", "focus ×1", "pressed ×1", "click ×2"]);
same("a theme that asks more is held by itself", plain(held("rest", "#909090", { theme: "light-7" }), held("rest", "#909090")), ["form/Pill web — light-7, rest ×1, lowest 3.20", `${PILL} ×1, lowest 3.20`]);
same("the other platform and another component are others", linesOf(held("rest", "#909090"), held("rest", "#909090", { platform: "native" }), held("rest", "#909090", { story: "components/form/Tag/Tag › Soft" })).length, 3);
same("a disabled word is no failure", linesOf(held("rest", "#909090", { verdict: "off" })), []);
const threwHere = { list: "unread", platform: "web", story: "components/form/Pill/Pill › Soft", state: "rest", why: "threw on A: no" };
same("a story that threw is a failure, once", plain(threwHere, threwHere), ["form/Pill web — every theme, rest ×1, lowest unread"]);
same("a story that did not open is one too, in no state", plain({ ...threwHere, state: "all" }, { ...threwHere, state: "unheard of", why: "another" }), ["form/Pill web — every theme, all ×2, lowest unread"]);
same("and it is said last, however the readings come", plain({ ...threwHere, state: "all", why: "another" }, threwHere).map((line) => line.split(", ")[1]), ["rest ×1", "all ×1"]);
same("two reasons, and two stories, are failures of their own", plain(threwHere, { ...threwHere, why: "painted nothing" }, { ...threwHere, story: "components/form/Pill/Pill › Solid" }), ["form/Pill web — every theme, rest ×3, lowest unread"]);
same("a word that could not be read is a failure, and does not hide the lowest", plain(held("rest", undefined, { verdict: "unread", why: "no pixel shows it", stated: undefined }), held("rest", "#909090")), [`${PILL} ×2, lowest 3.20`]);
same("the run says what was read, and in which story", [...failuresOf([held("hover", "#909090"), { ...threwHere, state: "hover" }]).values()].flat(), ['text <span> "New": #909090 on #ffffff reads 3.2, the theme declares 4.5 (Pill › Soft, hover)', "threw on A: no (Pill › Soft, hover)"]);

same("a contrast read off the pixels is not the lowest of the line: its pixel is the font's", [plain(held("rest", "#909090", { stated: undefined, ratio: 2 })), plain(held("rest", "#909090", { stated: undefined, ratio: 2 }), held("rest", "#919191"))], [[`${PILL} ×1, lowest varied`], [`${PILL} ×2, lowest 3.20`]]);
same("nor is a story that threw beside it", plain(held("rest", "#909090", { stated: undefined }), { ...threwHere, theme: "light" })[0].split(", ").at(-1), "lowest varied");

const setOf = (...findings) => linesOf(...findings).map((line) => line.split("set ")[1]).join();
const [one, two, three] = ["#909090", "#919191", "#929292"].map((ink) => held("rest", ink));
same("one fixed and another broken is another line at the same count", [setOf(one, two) === setOf(one, three), plain(one, two)[0] === plain(one, three)[0]], [false, true]);
same("the order they are read in, their words and their story change no line", linesOf(one, two), linesOf({ ...two, name: "Old", story: "components/form/Pill/Pill › Solid" }, one));

// ── The list only shrinks ───────────────────────────────────────────────────
const debt = { kind: "grandfathered", why: "before the gate" };
const argued = { kind: "exempt", why: "a story that shows on purpose what the package refuses to draw" };
const line = (count, { state = "rest", lowest = "3.20", set = "aaaaaaaa", theme = "form/Pill web — light" } = {}) => `${theme}, ${state} ×${count}, lowest ${lowest}, set ${set}`;
const listOf = (...lines) => new Map(lines.map((one) => (Array.isArray(one) ? one : [one, debt])));
const failing = (...lines) => new Map(lines.map((one) => [one, ["reading 0"]]));
const gate = (now, ledger, base) => evaluate({ failing: now, ledger, base, label: "[t]", ledgerPath: "list.json" }).failures;
/** What is listed is what fails: only main's list can refuse it. */
const against = (lines, base) => gate(failing(...listOf(...lines).keys()), listOf(...lines), listOf(...base));
const over = (count, allowed) => `form/Pill web — light: ${count} pairs on the list, origin/main allows ${allowed}. The list only shrinks`;
same("what is listed and still fails passes", against([line(2)], [line(2)]), []);
same("a new failure fails, and says what was read", gate(failing(line(1)), listOf(), listOf()), [`${line(1)} is not in list.json:\n      reading 0`]);
same("another set at the same count fails, twice: it is new, and the old one is gone", gate(failing(line(2, { set: "bbbbbbbb" })), listOf(line(2)), listOf(line(2))).length, 2);
same("a line that no longer fails has to go", gate(failing(), listOf(line(2)), listOf(line(2))).map((said) => said.split(":")[0]), ["stale exception"]);
same("a line added by hand fails", against([line(1)], []), [over(1, 0)]);
same("a line raised by hand fails, by number and not by its text", against([line(10)], [line(9)]), [over(10, 9)]);
same("a lowered line passes", against([line(1)], [line(2)]), []);
same("a pair may be seen first in another state", against([line(1), line(2, { state: "hover" })], [line(3)]), []);
same("but the states together may not rise", against([line(2), line(2, { state: "hover" })], [line(3)]), [over(4, 3)]);
same("another theme's room is not this one's", against([line(1)], [line(5, { theme: "form/Pill web — dark" })]), [over(1, 0)]);
same("the lowest may not go lower, whatever the count", against([line(1, { lowest: "2.10" })], [line(2)]), ["form/Pill web — light: the lowest on the list is 2.1, origin/main's is 3.2. The list only shrinks"]);
const higherAfter = [line(1, { lowest: "2.10" }), line(1, { state: "hover" }), line(1, { state: "focus", lowest: "unread" })];
same("whatever comes after it", against(higherAfter, [line(9)]).length, 1);
same("a pixel's worth lower is the same reading", against([line(1, { lowest: "3.19" })], [line(1)]), []);
same("the lowest of a theme is of all its states", against([line(1, { lowest: "2.10" })], [line(1), line(1, { state: "hover", lowest: "2.10" })]), []);
same("what could not be read, or varies, has no lowest", ["unread", "varied"].flatMap((lowest) => against([line(1, { lowest })], [line(1, { lowest })])), []);
same("a line nobody wrote is refused, never a crash", gate(failing(), listOf("form/Pill web"), listOf("form/Pill web")).length, 1);
same("a line argued in writing is not held to main's", against([[line(1), argued]], []), []);
same("one with no argument is refused", against([[line(1), { kind: "exempt", why: "by design" }]], []).length, 1);
same("with no list on main yet there is nothing to hold it to", gate(failing(line(1)), listOf(line(1)), null), []);

same("a line that names others than main's, and no fewer, is said", swapped(listOf(line(2, { set: "bbbbbbbb" })), listOf(line(2))), [PILL]);
same("one left alone, one lowered and one main has not are not", [swapped(listOf(line(2)), listOf(line(2))), swapped(listOf(line(1, { set: "bbbbbbbb" })), listOf(line(2))), swapped(listOf(line(1)), listOf())], [[], [], []]);

const rewrite = (now, ledger, base, outOfReach = []) => lower({ failing: now, ledger, base, outOfReach, reason: "new" });
same("the list is lowered, and a kept line keeps its reason", rewrite(failing(line(1)), listOf([line(2), argued], line(1, { state: "hover" })), listOf(line(2))), { next: { [line(1)]: argued } });
same("the list is never raised", [rewrite(failing(line(3)), listOf(line(2)), listOf(line(2))), rewrite(failing(line(1)), listOf(), listOf())], [{ grew: [over(3, 2)] }, { grew: [over(1, 0)] }]);
const [inA, inAb, inB] = ["a/A web — light", "a/B web — light", "b/A web — light"].map((theme) => line(1, { theme }));
same("the first list is written whole, by component, plain lines as text", JSON.stringify(rewrite(failing(inB, inA), listOf(), null, [[inAb, debt]])), JSON.stringify({ next: { [inA]: "new", [inAb]: "before the gate", [inB]: "new" } }));

// ── What a change reaches ───────────────────────────────────────────────────
same("a run of some components speaks of theirs, and of one that is gone", [...inReach(listOf(inA, inAb, inB), new Set(["a/A web"]), new Set(["a/A web", "a/B web"])).keys()], [inA, inB]);
same("a run that cannot tell which are gone speaks of its own only", [...inReach(listOf(inA, inB), new Set(["a/A web"]), null).keys()], [inA]);
const everyTheme = line(1, { theme: "form/Pill web — every theme", lowest: "unread" });
same("a run of some themes speaks of theirs, and of what no theme could show", [...inThemes(listOf(line(1), line(1, { theme: "form/Pill web — light-7" }), everyTheme), ["light"]).keys()], [line(1), everyTheme]);
const edited = (now, base) => [...editedComponents(listOf(...now), listOf(...base))];
same("a line taken off, added or reworded has its component read", [edited([], [inA]), edited([inA], []), edited([[inA, argued]], [inA])], [["a/A web"], ["a/A web"], ["a/A web"]]);
same("a line left alone has not", edited([[inA, { ...debt }]], [inA]), []);

const numbers = Array.from({ length: 10 }, (_, i) => i);
const under = (limit) => (job) => job < limit;
same("a run with room reads every component", spread(numbers, 10, under(0)), { taken: numbers, left: [] });
same("one with less reads the change's own, then an even spread of the others, and says what it left", spread(numbers, 4, under(2)), { taken: [0, 1, 2, 6], left: [3, 4, 5, 7, 8, 9] });
same("one with less than the change's own spreads those", spread(numbers, 2, under(8)).taken, [0, 4]);
const sized = [3, 9, 4, 5].map((stories) => ({ stories }));
const sizes = (part) => shardOf(sized, part).map(({ stories }) => stories);
same("the parts of a run are even in stories, longest first", [sizes("1/2"), sizes("2/2")], [[9, 3], [5, 4]]);
same("one part is all of it", sizes("1/1"), [9, 5, 4, 3]);
same("a part that is not there is refused", ["3/2", "0/2", "x"].map((part) => { try { return shardOf(sized, part); } catch ({ message }) { return message; } }), ["3/2", "0/2", "x"].map((part) => `--shard ${part}: say it as 2/3`));

const graph = { "<stdin>": ["app", "s/A", "s/B"], app: ["theme"], "s/A": ["pill"], "s/B": ["box", "pill"], pill: ["theme", "ink"], box: ["loop"], loop: ["box"], theme: [], ink: [] };
const reach = (...changed) => reached({ files: ["A", "B"], graph, changed, storyPath: (file) => `s/${file}` });
same("a story is reached by itself", reach("s/A"), ["A"]);
same("a component reaches the stories that show it", [reach("box"), reach("pill")], [["B"], ["A", "B"]]);
same("so does what a component imports", reach("ink"), ["A", "B"]);
same("what the page itself stands on reaches every story", [reach("theme"), reach("app")], [["A", "B"], ["A", "B"]]);
same("files that import each other end", reach("loop"), ["B"]);
same("a file no story imports reaches none", [reach("README.md"), reach()], [[], []]);

// ── What the styles say a word stands on ────────────────────────────────────
const layer = (fill, ...more) => ({ fill, more });
const OPAQUE = layer([20, 40, 60, 1]);
same("a thin fill lies on the one under it, the nearest first", groundOf([layer([255, 255, 255, 0.5]), OPAQUE]), { flat: [138, 148, 158], on: "rgb(138, 148, 158)" });
same("a word on no fill stands on the white of the page", groundOf([]).flat, [255, 255, 255]);
same("a gradient anywhere under it is no one colour, and is told by its layers", [groundOf([OPAQUE, layer([0, 0, 0, 0], "a gradient")]).flat, groundOf([layer([0, 0, 0, 0], "a gradient")]).on], [null, '[{"fill":[0,0,0,0],"more":["a gradient"]}]']);
same("a gradient of one colour is that colour", ["rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.05)", "rgb(0, 0, 0), rgb(9, 9, 9)", "90deg, rgb(0, 0, 0), rgb(0, 0, 0)"].map((stops) => plainOf(`linear-gradient(${stops})`) ?? null), ["rgba(255, 255, 255, 0.05)", null, null]);
same("a picture over it is not", plainOf("url(a.png), linear-gradient(rgb(0, 0, 0), rgb(0, 0, 0))"), undefined);
same("a fill over another is one fill, and two of nothing are nothing", [lit([0, 0, 0, 1], [200, 100, 50, 0.5]), lit([100, 100, 100, 0.5], [200, 100, 50, 0.5]).map((part) => part.toFixed(2)), lit([0, 0, 0, 0], [0, 0, 0, 0])], [[100, 50, 25, 1], ["166.67", "100.00", "66.67", "0.75"], [0, 0, 0, 0]]);
const [ONE, TWO, PHOTO] = [{ on: "one" }, { on: "two" }, { photo: true }];
same("a word stands on what most of it stands on, or on a photo if any of it does", [[TWO, ONE, ONE], [ONE, TWO], [ONE, ONE, PHOTO]].map(mostOf), [ONE, ONE, PHOTO]);

// ── The trees ───────────────────────────────────────────────────────────────
const dir = mkdtempSync(join(tmpdir(), "contrast-compare-"));
const put = (path, text = "") => {
  mkdirSync(dirname(join(dir, "packages/ui", path)), { recursive: true });
  writeFileSync(join(dir, "packages/ui", path), text);
};
for (const name of ["form/Button/Button", "form/Button/Button.native", "form/ButtonGroup/ButtonGroup", "layout/Box/Box", "layout/Row.native"]) put(`src/components/${name}.stories.tsx`);
put("entries.native.json", JSON.stringify({ button: "src/components/form/Button/index.native.ts" }));
const tree = openTree(dir, {});
const files = (platform, only = []) => storyFiles(tree, platform, only).map((file) => file.split("/").at(-1).replace(".stories.tsx", ""));
same("the web reads every story but the native ones", files("web"), ["Button", "ButtonGroup", "Box"]);
same("native reads its own stories and those of a folder with a native entry", files("native"), ["Button.native", "Button", "Row.native"]);
same("one folder is not its longer-named neighbour", files("web", ["form/Button"]), ["Button"]);
same("nor is a folder named by the end of its name", files("web", ["ton"]), []);
same("a folder is named from the start of the tree too", files("web", ["components/layout"]), ["Box"]);
same("one story file can be named", files("web", ["ButtonGroup.stories"]), ["ButtonGroup"]);
same("a part is a folder or a file's own name", ["form/Button", "Button", "Butt", "ton"].map((part) => inPart("components/form/Button/Button.stories.tsx", part)), [true, true, false, false]);
same("a file is named by itself where its folder has another name", inPart("components/form/inputs/Switch.stories.tsx", "Switch"), true);

// ── The fonts ───────────────────────────────────────────────────────────────
const fontless = (() => {
  try {
    return pinFonts({ root: dir, out: dir });
  } catch (error) {
    return error.message.split(" in ")[0];
  }
})();
same("a run with no font to draw with does not start", fontless, "no font to draw the words with");
const repo = dirname(import.meta.dirname);
const { FONTCONFIG_FILE: pinned, PATH } = pinFonts({ root: repo, out: dir });
same("every word is drawn in the repo's own font, whatever the machine has", [readFileSync(pinned, "utf8").match(/<dir>(.*?)<\/dir>/g), PATH], [[`<dir>${repo}/packages/pdf/src/fonts</dir>`], process.env.PATH]);
rmSync(dir, { recursive: true });

if (failures > 0) process.exit(1);
console.log(`${LABEL} ok`);
