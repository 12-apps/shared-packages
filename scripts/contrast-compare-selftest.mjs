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
import { literal, openTree, storyFiles } from "./lib/contrast-compare-trees.mjs";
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
const awkward = 'a"</script>\u2028\u2029\\b';
same("a file's name goes into the bundle as a literal nothing in it can end", [literal(awkward), JSON.parse(literal(awkward)) === awkward], ['"a\\"\\u003c/script\\u003e\\u2028\\u2029\\\\b"', true]);
rmSync(dir, { recursive: true });

if (failures > 0) process.exit(1);
console.log(`${LABEL} ok`);
