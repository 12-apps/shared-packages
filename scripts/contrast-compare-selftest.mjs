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
import { BLACK, BOX, checks, GREY, inside, LETTER, picture, png, scene, WHITE } from "./contrast-compare-fixtures.mjs";
import { literal, openTree, storyFiles } from "./lib/contrast-compare-trees.mjs";
import { compareScene, hex as hexOf, judge, minimumFor, onlyColour, paintedDifferences, ratio, statedReasons, verdict } from "./lib/contrast-compare-verdict.mjs";

const { same, end } = checks("contrast-compare selftest");
const HELD = { text: 4.5, large: 3, nonText: 3 };

// ── What a contrast is worth ────────────────────────────────────────────────
same("black on white reads 21", ratio(BLACK, WHITE).toFixed(2), "21.00");
same("#767676 on white reads 4.54", ratio(GREY, WHITE).toFixed(2), "4.54");

same("B lower and under the number fails", verdict(4.3, 4.1, 4.5), "below-min");
same("B lower from over the number to under it fails", verdict(4.6, 4.4, 4.5), "below-min");
same("B lower fails when A held the number, though B still holds it", verdict(9, 5, 4.5), "lost-headroom");
same("B exactly at the number is not under it", verdict(5, 4.5, 4.5), "lost-headroom");
same("B higher passes, even under the number", verdict(2, 3, 4.5), "ok");
same("a step within the tolerance is the same reading", verdict(4.6, 4.585, 4.5), "ok");
same("a step past the tolerance is not", verdict(4.6, 4.57, 4.5), "lost-headroom");

same("text is held to 4.5", minimumFor({ kind: "text" }, HELD), 4.5);
same("large text is held to 3", minimumFor({ kind: "text", large: true }, HELD), 3);
same("a mark is held to 3, and a word a pseudo-element draws to a word's number", [{ kind: "edge" }, { kind: "pseudo", word: true }].map((item) => minimumFor(item, HELD)), [3, 4.5]);
same("a theme's own number wins", minimumFor({ kind: "text" }, { ...HELD, text: 7 }), 7);
same("no step is small enough to cross the number", [verdict(4.51, 4.495, 4.5), verdict(4.5, 4.481, 4.5)], ["below-min", "below-min"]);
same("a word made smaller is held to its own number", [verdict(3.5, 3.5, 4.5, 3), verdict(2.9, 2.9, 4.5, 3), verdict(5, 5, 4.5, 3)], ["below-min", "ok", "ok"]);

// ── A colour, or another way of painting ────────────────────────────────────
same("another fill is a colour", onlyColour("background", "rgb(1, 2, 3)", "rgb(4, 5, 6)"), true);
same("another alpha of a fill is not", onlyColour("background", "rgba(1, 2, 3, 0.1)", "rgba(1, 2, 3, 0.2)"), false);
const SLASHED = [["color(srgb 1 1 1 / 0.9)", "color(srgb 1 1 1 / 0.1)"], ["oklch(0.5 0.1 20 / 90%)", "oklch(0.5 0.1 20 / 0.1)"], ["oklab(0.5 0.1 0.1 / 0.9)", "oklab(0.5 0.1 0.1)"]];
same("an alpha counts in every form a colour takes", SLASHED.map(([a, b]) => [onlyColour("background", a, b), onlyColour("background", a, a.replace(/0\.5|1 1/, "0 1"))]), Array(3).fill([false, true]));
same("so does it inside a shadow", ["lab", "lch", "hwb"].map((form) => onlyColour("shadow", `${form}(1 2 3 / 0.9) 0px 1px`, `${form}(1 2 3 / 0.1) 0px 1px`) || !onlyColour("shadow", `${form}(1 2 3) 0px 1px`, `${form}(4 5 6) 0px 1px`)), [false, false, false]);
same("90% and 0.9 are one alpha", onlyColour("background", "color(srgb 1 1 1 / 90%)", "color(srgb 0 1 1 / 0.9)"), true);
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
const drawn = picture(40, 30, (x, y) => [x * 3, y * 5, 7]);
same("a picture is decoded to the pixels it was made of", decode(png(drawn)).data.equals(drawn.data), true);

const [readable, chip] = scene(WHITE, [70, 70, 70]);
same("a word is read on the fill it stands on, not on the page", [readable.ground, readable.ratio.toFixed(1)], ["#464646", "9.4"]);
same("a fill is read against what is around it", [chip.ink, chip.ground], ["#464646", "#ffffff"]);
const faint = scene(BLACK, WHITE, { opacity: 0.5 })[0];
same("the opacity a word fades by counts", faint.ink, "#808080");
const gone = readItems([{ at: "0", kind: "text", rect: BOX, ink: [0, 0, 0, 1], opacity: 1, under: [0, 0, 0, 0] }], { full: drawn, noWords: drawn })[0];
same("a word no pixel shows is said to be unread", gone.problem, "no pixel shows it");

// ── Two scenes judged ───────────────────────────────────────────────────────
const verdicts = (a, b, declared = HELD) => judge(a, b, declared).judged.map((one) => [one.kind, one.verdict]);
same("equal scenes give nothing to judge", verdicts(scene(WHITE, GREY), scene(WHITE, GREY)), []);
same("a word that falls under the number is named", verdicts(scene(WHITE, GREY), scene(WHITE, [130, 130, 130]))[0], ["text", "below-min"]);
same("a word that falls but holds is named", verdicts(scene(WHITE, [70, 70, 70]), scene(WHITE, GREY))[0], ["text", "lost-headroom"]);
same("the declared number decides", verdicts(scene(WHITE, [70, 70, 70]), scene(WHITE, GREY), { ...HELD, text: 7 })[0], ["text", "below-min"]);
same("a word only A has is one-sided", judge(scene(WHITE, GREY), scene(WHITE, GREY).slice(1), HELD).oneSided.map(({ kind, side }) => [kind, side]), [["text", "A"]]);
same("a word only one side could be read on is unread", judge(scene(WHITE, GREY), [{ ...scene(WHITE, GREY)[0], problem: "no pixel shows it" }], HELD).unread.map(({ why }) => why), ["A: read; B: no pixel shows it"]);
same("and is given no contrast", verdicts(scene(WHITE, GREY).slice(0, 1), [{ ...scene(WHITE, GREY)[0], problem: "no pixel shows it", ratio: undefined }]), []);

// ── The report ──────────────────────────────────────────────────────────────
const place = { platform: "web", story: "components/form/Button/Button › Solid", state: "rest", theme: "light" };
const count = { stories: 1, scenes: 1, painted: 1, pictured: 1, late: 0, sameControl: 0 };
const contrast = (a, b) => ({ ...place, ...judge(scene(WHITE, a), scene(WHITE, b), HELD).judged[0], list: "contrast" });
const run = (findings, known = []) => report({ findings, moved: [], known, count });
const opacity = { ...place, list: "painted", tag: "div", property: "opacity", a: "0.55", b: "0.75", covered: false };
const threw = { ...place, list: "unread", why: "threw on B: no", fault: true };
const alike = { ...place, list: "unread", why: "threw the same on A and B: no" };
const unseen = { ...place, list: "unread", why: "no pixel shows it" };
same("nothing found passes", run([]).failed, false);
same("a contrast that rose passes", run([contrast(GREY, [70, 70, 70])]).failed, false);
same("a contrast that fell fails", run([contrast([70, 70, 70], GREY)]).failed, true);
same("a contrast that fell under the number fails", run([contrast(GREY, [130, 130, 130])]).failed, true);
same("another way of painting fails until its reason is stated", [run([opacity]).failed, run([opacity], [{ what: "*opacity*", reason: "a dimmed row reads" }]).failed], [true, false]);
same("what was not read fails until its reason is stated", [run([unseen]).failed, run([unseen], [{ story: "*Solid", reason: "a map" }]).failed], [true, false]);
same("no reason covers a crash, nor a throw of one side", run([threw], [{ what: "*", reason: "no" }]).failed, true);
same("one covers what both sides threw alike, and only once it is stated", [run([alike]).failed, run([alike], [{ story: "*Solid", what: "threw the same*", reason: "it rejects on purpose" }]).failed], [true, false]);
same("a reason cannot excuse a contrast that fell", run([contrast([70, 70, 70], GREY)], [{ story: "*", reason: "no" }]).failed, true);
const met = run([{ ...opacity, covered: true }]);
same("a colour a reading covers is counted, not listed", [met.failed, met.lines.at(-2).includes("1 changes of colour covered")], [false, true]);
same("a reason for another story excuses nothing", run([unseen], [{ story: "*Ghost", reason: "no" }]).failed, true);

const themeA = flatPalette({ background: { default: "#fff" }, primary: { main: "#6366f1", light: "rgb(130, 132, 243)" }, mode: "light" });
const themeB = flatPalette({ background: { default: "#ffffff" }, primary: { main: "#5f61e7", light: "#8284f3", hover: "#4547a8" }, mode: "light" });
same("only a colour that moves is listed, however it is written", movedColours(themeA, themeB, "light"), ["  light primary.main: #6366f1 to #5f61e7, contrast 4.47 to 4.83"]);

// ── Pictures, reading by reading ────────────────────────────────────────────
const [DARK, PALE] = [[70, 70, 70], [150, 150, 150]];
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
const less = [0, 1, 2].map((part) => WHITE.map((full, i) => (i === part ? 200 : full)));
same("a letter that differs in one channel alone is one", less.map((ink) => words(wordOn(() => WHITE, () => ink))), Array(3).fill("#000000 on #ffffff"));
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
/** A box whose pixels are a function of how deep they are, on a white page. */
const deep = (rect, paint) => ({ noIcons: picture(40, 40, (x, y) => paint(Math.min(x - rect[0], y - rect[1], rect[0] + rect[2] - 1 - x, rect[1] + rect[3] - 1 - y))) });
const fillOf = (rect, paint, more) => only("mark", { rect, sides: ["Top", "Right", "Bottom", "Left"], covers: ["0|background"], ...more }, deep(rect, (depth) => (depth < 0 ? WHITE : paint(depth))));
const FOUR = { borders: { Top: 4, Right: 4, Bottom: 4, Left: 4 } };
same("however thick the border is", [1, 3, 4, 8].map((line) => words(fillOf([10, 10, 20, 20], (depth) => (depth < line ? BLACK : GREY), { borders: { Top: line, Right: line, Bottom: line, Left: line } }))), Array(4).fill("#767676 on #ffffff"));
same("and past its soft edge", words(fillOf([10, 10, 20, 20], (depth) => (depth < 2 ? PALE : GREY))), "#767676 on #ffffff");
const lopsided = { noIcons: picture(40, 30, (x, y) => (!inside(x, y) ? WHITE : y < 11 || y > 12 ? BLACK : GREY)) };
same("nor in the border across from it", words(only("mark", { sides: ["Top"], borders: { Top: 1, Bottom: 7 } }, lopsided)), "#767676 on #ffffff");
const thin = [[10, 10, 20, 1], [10, 10, 20, 2], [10, 10, 20, 3], [10, 10, 1, 20], [10, 10, 2, 20]];
same("a bar is read in itself, however thin", thin.map((rect) => words(only("mark", { rect, sides: rect[2] > rect[3] ? ["Top", "Bottom"] : ["Left", "Right"] }, deep(rect, (depth) => (depth < 0 ? WHITE : BLACK))))), Array(5).fill("#000000 on #ffffff"));
const veiled = (paint, more) => fillOf([10, 10, 20, 20], paint, { paint: GREY, ...more }).covers;
same("a fill under something else is read, and speaks for nothing", [veiled(() => GREY), veiled(() => BLACK), veiled((depth) => (depth < 4 ? BLACK : GREY)), veiled((depth) => (depth < 4 ? BLACK : GREY), FOUR)], [["0|background"], [], [], ["0|background"]]);
const mostly = deep([10, 10, 20, 20], (depth) => (depth < 0 ? WHITE : BLACK)).noIcons;
const foot = { noIcons: picture(40, 40, (x, y) => (inside(x, y - 10) && y > 25 ? GREY : [...mostly.data.subarray((y * 40 + x) * 3, (y * 40 + x) * 3 + 3)])) };
const footed = only("mark", { rect: [10, 10, 20, 20], sides: ["Top", "Right", "Bottom", "Left"], paint: GREY, covers: ["0|background"] }, foot);
same("one that shows on one side is read there", [words(footed), footed.covers], ["#767676 on #ffffff", ["0|background"]]);
const lineUnder = (drawnAs) => only("edge", { rect: BOX, sides: ["Top"], width: 1, paint: BLACK, covers: ["0|borderTop"] }, { noIcons: picture(40, 30, (x, y) => (inside(x, y) && y === 10 ? drawnAs : WHITE)) }).covers;
same("so is a line, though a soft one is still itself", [BLACK, [90, 90, 90], [240, 240, 240]].map(lineUnder), [["0|borderTop"], ["0|borderTop"], []]);
const uneven = { noIcons: picture(40, 30, (x, y) => (!inside(x, y) ? WHITE : y === 10 ? BLACK : PALE)) };
same("one strong side does not speak for a weak line", words(only("edge", { sides: ["Top", "Bottom", "Left"] }, uneven)), "#969696 on #ffffff");
const { large, off, tag, part, word } = readItems([{ ...plainWord, large: true, off: true, part: "Top", word: true }], { full: drawn, noWords: drawn })[0];
same("a reading keeps what the item is", { large, off, tag, part, word }, { large: true, off: true, tag: "span", part: "Top", word: true });

const wide = [BLACK, WHITE].map((last) => picture(900, 12, (x, y) => (x >= 890 && y < 4 ? last : WHITE)));
same("a box is read to its far end, however wide", words(readItems([{ ...plainWord, kind: "icon", rect: [0, 0, 900, 12] }], { noWords: wide[0], noIcons: wide[1] })[0]), "#000000 on #ffffff");
const tall = [BLACK, WHITE].map((last) => picture(12, 900, (x, y) => (y >= 890 && x < 4 ? last : WHITE)));
same("and however tall", words(readItems([{ ...plainWord, kind: "icon", rect: [0, 0, 12, 900] }], { noWords: tall[0], noIcons: tall[1] })[0]), "#000000 on #ffffff");
// 60,000 pixels, the strong ones where a step of 1,000 never lands.
const strong = [(x) => x % 100 >= 50 && x % 100 < 60, (_, y) => y >= 180];
const crowd = strong.map((where) => [(x, y) => (where(x, y) ? BLACK : DARK), () => WHITE].map((paint) => picture(300, 200, paint)));
same("of more pixels than are kept, every part of the box is still among them", crowd.map(([noWords, noIcons]) => words(readItems([{ ...plainWord, kind: "icon", rect: [0, 0, 300, 200] }], { noWords, noIcons })[0])), Array(2).fill("#000000 on #ffffff"));

// ── A colour is judged only by its own reading ──────────────────────────────
const paintRow = (property, value) => ({ at: "0", tag: "span", name: "New", paint: { [property]: value } });
const readOf = (ink, more = {}) => ({ at: "0", tag: "span", name: "New", kind: "edge", part: "Top", covers: ["0|borderTop"], ink: hexOf(ink), ground: "#ffffff", ratio: ratio(ink, WHITE), ...more });
const listed = (property, readA, readB) => compareScene({ rows: [paintRow(property, "rgb(0, 0, 0)")], read: readA }, { rows: [paintRow(property, "rgb(9, 9, 9)")], read: readB }, HELD).painted.map(({ covered }) => covered);
const unreadable = { problem: "no pixel shows it" };
same("a colour whose change was read on both sides is covered", listed("borderTop", [readOf(BLACK)], [readOf(GREY)]), [true]);
same("one the reading saw nothing of is not, though the ground moved", [listed("borderTop", [readOf(BLACK)], [readOf(BLACK)]), listed("borderTop", [readOf(BLACK)], [readOf(BLACK, { ground: "#eeeeee" })])], [[false], [false]]);
same("another side of the same box is not", listed("borderLeft", [readOf(BLACK)], [readOf(GREY)]), [false]);
same("nor what one side, or neither, could read", [[readOf(BLACK), readOf(GREY, unreadable)], [readOf(BLACK, unreadable), readOf(GREY)], [readOf(BLACK, unreadable), readOf(GREY, unreadable)]].map(([a, b]) => listed("borderTop", [a], [b])), [[false], [false], [false]]);
same("nor a change that is more than a colour, though its element is read", compareScene({ rows: [paintRow("background", "rgba(0, 0, 0, 0.9)")], read: [readOf(BLACK, { covers: ["0|background"] })] }, { rows: [paintRow("background", "rgba(0, 0, 0, 0.1)")], read: [readOf(GREY, { covers: ["0|background"] })] }, HELD).painted[0].covered, false);
same("nor what only one side has a reading of", [listed("borderTop", [readOf(BLACK)], []), listed("borderTop", [], [readOf(GREY)])], [[false], [false]]);
same("nor a paint two different readings speak for", listed("borderTop", [readOf(BLACK), readOf(BLACK, { part: "Left", covers: [] })], [readOf(GREY, { covers: [] }), readOf(GREY, { part: "Left" })]), [false]);

// ── Many tones: the strongest hides the others ──────────────────────────────
/** An icon half black and half white, or a photo, on a chip of one grey. */
const onChip = (chipOf, more) => {
  const noIcons = picture(40, 30, (x, y) => (inside(x, y) ? chipOf : BLACK));
  const noWords = picture(40, 30, (x, y) => (inside(x, y) ? (x < 20 ? BLACK : WHITE) : BLACK));
  return readItems([{ ...plainWord, kind: "icon", covers: [], ...more }], { noWords, noIcons });
};
const twoTones = [[136, 136, 136], [170, 170, 170]];
const toneTold = (more, chips = twoTones) => judge(...chips.map((grey) => onChip(grey, more)), HELD).unread.map(({ why }) => why);
const TONES = "its ground moved, and not every tone of it is read";
same("an icon of many tones is told when its ground moved, not when it stayed", [toneTold({ tones: true }), toneTold({ tones: true }, [twoTones[0], twoTones[0]])], [[TONES], []]);
same("one of a single tone is only judged", toneTold({}), []);
same("and its strongest tone is judged all the same", judge(...twoTones.map((grey) => onChip(grey, { tones: true })), HELD).judged.map(({ verdict: found }) => found), ["ok"]);
const veiledWord = (left, right) => wordOn((x) => (x < 20 ? left : right), () => BLACK, { measured: true });
same("so is a word whose ink is taken from the picture, where it stands on two grounds", [[veiledWord(WHITE, PALE), veiledWord(WHITE, GREY)], [veiledWord(PALE, PALE), veiledWord(GREY, GREY)]].map(([a, b]) => judge([a], [b], HELD).unread.map(({ why }) => why)), [[TONES], []]);
const photo = { kind: "picture", rect: [14, 12, 8, 5], sides: ["Top", "Right", "Bottom", "Left"] };
same("a photo is told when what is around it moved, and is given no contrast", [toneTold(photo), toneTold(photo, [twoTones[0], twoTones[0]]), judge(...twoTones.map((grey) => onChip(grey, photo)), HELD).judged], [[TONES], [], []]);
same("each side of a box is judged alone", judge([readOf(BLACK), readOf(BLACK, { part: "Left" })], [readOf(BLACK), readOf([240, 240, 240], { part: "Left" })], HELD).judged.map(({ verdict: found }) => found), ["below-min"]);
const both = (ink, moreA, moreB) => judge([readOf(ink, moreA)], [readOf(ink, moreB)], HELD).judged.map(({ minimum, verdict: found }) => [minimum, found]);
const MID = [140, 140, 140];
same("the same colours are judged again when the word shrinks, by each side's own number", [both(MID, { kind: "text", large: true }, { kind: "text", large: false }), both([200, 200, 200], { kind: "text", large: true }, { kind: "text", large: false }), both(MID, {}, {})], [[[4.5, "below-min"]], [], []]);
same("an edge is held to an edge's number", judge([readOf(BLACK)], [readOf([240, 240, 240])], HELD).judged[0].minimum, 3);
same("a contrast that only rose is told as judged, by its ink or its ground", [judge([readOf(GREY)], [readOf(BLACK)], HELD), judge([readOf(BLACK, { ground: "#eeeeee", ratio: 18 })], [readOf(BLACK)], HELD)].map(({ judged }) => judged.map(({ verdict: found }) => found)), [["ok"], ["ok"]]);
same("a contrast is never rounded up to the number it misses", judge([readOf(BLACK)], [readOf([119, 119, 119])], HELD).judged[0].b.ratio, 4.47);
const byStyle = readOf(BLACK, { reckoned: true });
same("a word a picture shows on one side only is unread, one no picture shows is read by its styles on both", [judge([readOf(BLACK)], [byStyle], HELD).unread.map(({ why }) => why), judge([byStyle], [byStyle], HELD).unread.length], [["A: read; B: no pixel shows it"], 0]);

// ── A strong side hides no lost one ─────────────────────────────────────────
/** A fill flush with three sides of its track, as a button's progress is, on a white page. */
const FULL = ["Top", "Right", "Bottom", "Left"];
const [NAVY, BLUE, STEEL] = [[17, 82, 147], [25, 118, 210], [13, 60, 110]];
const flush = (fillAs, trackAs, more = {}) => only("mark", { rect: [10, 10, 10, 10], sides: FULL, paint: fillAs, covers: ["0|background"], ...more }, { noIcons: picture(40, 30, (x, y) => (!inside(x, y) ? WHITE : x < 20 ? fillAs : trackAs)) });
const toldSides = (a, b) => judge([a], [b], HELD).judged.map(({ verdict: found, where }) => [found, where ?? "whole"]);
same("a fill whose track takes its colour is told by the side that was lost", toldSides(flush(NAVY, BLUE), flush(NAVY, NAVY)), [["below-min", "Right"]]);
same("so is one that rose everywhere else", toldSides(flush(BLUE, STEEL), flush(NAVY, STEEL)), [["below-min", "Right"]]);
same("one that darkens on every side passes", toldSides(flush(BLUE, WHITE), flush(NAVY, WHITE)), [["ok", "whole"]]);
same("one that was as close to its track before is no finding", toldSides(flush(NAVY, NAVY), flush(NAVY, NAVY)), []);
same("a side that falls and still holds its number is not lost", toldSides(flush(NAVY, WHITE), flush(NAVY, [235, 235, 235])), []);
const ringed = (right) => only("ring", { rect: BOX, width: 2, offset: 2, sides: FULL }, { noIcons: picture(40, 30, (x, y) => (inside(x, y) || x < 8 || x >= 32 || y < 8 || y >= 22 ? WHITE : x >= 30 ? right : NAVY)) });
same("a ring that pales on one side is told by it", toldSides(ringed(NAVY), ringed([235, 235, 235])), [["below-min", "Right"]]);

// ── A shape on another is not read against it ───────────────────────────────
const drawing = (inkOf, rect, more) => ({ ...plainWord, at: "0", kind: "shape", ink: [...inkOf, 1], rect, covers: ["0|fill"], ...more });
const LINE_ON = drawing(NAVY, [0, 14, 40, 0], { at: "1", tag: "path", covers: ["1|stroke"] });
const PALEST = [224, 224, 224];
const shapesJudged = (...sides) => {
  const [a, b] = sides.map((shapes) => ({ rows: [paintRow("fill", `rgb(${shapes[0].ink.slice(0, 3)})`)], read: readItems(shapes, onWhite) }));
  const { painted, unread } = compareScene(a, b, HELD);
  return [painted.map(({ covered }) => covered), unread.length];
};
same("a bar that takes the colour of the line over it is unread, and not covered", shapesJudged([drawing(PALEST, BOX), LINE_ON], [drawing(NAVY, BOX), LINE_ON]), [[false], 1]);
same("a bar alone that darkens is covered", shapesJudged([drawing(PALEST, BOX)], [drawing(NAVY, BOX)]), [[true], 0]);
const nextTo = (rect) => shapesJudged(...[PALEST, NAVY].map((inkOf) => [drawing(inkOf, BOX), drawing(NAVY, rect, { at: "1", tag: "path" })]));
const aroundBy = (gap) => [[30 + gap, 10, 5, 10], [5 - gap, 10, 5, 10], [10, 20 + gap, 20, 5], [10, 5 - gap, 20, 5]].map(nextTo);
same("one that touches it on any side counts, one that stands apart does not", [aroundBy(0), aroundBy(3)], [Array(4).fill([[false], 1]), Array(4).fill([[true], 0])]);
same("nor does one that cannot be seen", shapesJudged(...[PALEST, NAVY].map((inkOf) => [drawing(inkOf, BOX), { ...LINE_ON, opacity: 0 }])), [[true], 0]);
same("nor is a fill inside its own line covered", shapesJudged([drawing(PALEST, BOX, { twoPaints: true })], [drawing(NAVY, BOX, { twoPaints: true })]), [[false], 1]);
same("shapes that kept their colour are not told", shapesJudged([drawing(NAVY, BOX), LINE_ON], [drawing(NAVY, BOX), LINE_ON]), [[], 0]);

// ── Pairs and reasons ───────────────────────────────────────────────────────
same("a word B raises, or lowers from under the number, is no failure", [verdict(3, 3.5, 4.5), verdict(4.6, 4.59, 4.5)], ["ok", "ok"]);
same("another alpha of an ink or of a border is a colour: the reading covers it", ["ink", "borderTop"].map((property) => onlyColour(property, "rgba(1, 2, 3, 0.1)", "rgba(1, 2, 3, 0.2)")), [true, true]);
const [leftOut, added] = [paintedDifferences([row("0", "Save", { ink: "a" })], []), paintedDifferences([], [row("0", "Save", { ink: "b" })])];
same("an element only one side paints is a difference", [leftOut, added].map(([one]) => [one.a, one.b, one.colourOnly]), [["a", undefined, false], [undefined, "b", false]]);
same("a word only B has is one-sided too", judge([], scene(WHITE, GREY).slice(0, 1), HELD).oneSided.map(({ kind, side }) => [kind, side]), [["text", "B"]]);
same("a contrast is said to two places", judge(scene(WHITE, DARK), scene(WHITE, GREY), HELD).judged[0].b, { ink: "#ffffff", ground: "#767676", ratio: 4.54 });
const hidden = (ink) => wordOn(() => WHITE, () => WHITE, { ink });
same("a word unread on both sides is said to be, with the same ink or another", [[...BLACK, 1], [...GREY, 1]].map((ink) => judge([hidden([...BLACK, 1])], [hidden(ink)], HELD).unread.length), [1, 1]);
const whyNot = (entries) => {
  try {
    statedReasons(entries);
    return "";
  } catch (error) {
    return error.message;
  }
};
const throws = (entries) => whyNot(entries) !== "";
same("a reason has to say what it is about", [throws([{ platform: "web", reason: "a photo" }]), throws([{ what: "*" }]), throws([{ what: "*", reason: " " }]), throws([{ what: "*", reason: "a photo" }])], [true, true, true, false]);
same("a field that is not one is refused, never passed over", [{ stroy: "*Solid" }, { Story: "*Solid" }, { story: 7 }, { theme: "" }].map((more) => throws([{ what: "*", reason: "a photo", ...more }])), [true, true, true, true]);
same("the entries are a list", whyNot({ what: "*", reason: "a photo" }), "the known entries are not a list");
const stated = statedReasons([{ story: "*Solid", what: "*opacity*", reason: "one" }, { story: "a.b", reason: "two" }]);
same("every field of an entry has to match, and a dot is a dot", [{ story: "x Solid", what: "ink" }, { story: "axb" }, { story: "x Solid", what: "an opacity" }].map(stated.reasonFor), [undefined, undefined, "one"]);
same("each entry counts what it covered", stated.covered().map(({ entry, count: met }) => [entry.reason, met]), [["one", 1], ["two", 0]]);

// ── What the report says ────────────────────────────────────────────────────
const lineOf = (findings, part, known) => run(findings, known).lines.join("\n").split("\n").filter((line) => line.includes(part)).map((line) => line.trim());
const fell = contrast(DARK, GREY);
const other = { ...opacity, story: "components/layout/Box/Box › Flat" };
same("the same finding is told once, with its count and where", lineOf([fell, { ...fell, theme: "dark", state: "hover" }], "2x"), ["2x · rest, hover · light, dark · e.g. Button › Solid"]);
same("the most frequent comes first, by its folder", lineOf([other, opacity, opacity], "<div>"), ["web form/Button: <div> opacity: 0.55 to 0.75", "web layout/Box: <div> opacity: 0.55 to 0.75"]);
same("a known entry is told with how many it covered", lineOf([opacity, opacity], "known entry", [{ what: "*opacity*", reason: "dimmed" }]), ['known entry, 2 findings covered: {"what":"*opacity*","reason":"dimmed"}']);
same("palettes nobody read are not told as none moved", report({ findings: [], moved: null, known: [], count }).lines[0], "Default colours: not read");
same("a finding of no theme is of every theme", lineOf([{ ...threw, theme: undefined }], "1x"), ["1x · rest · every theme · e.g. Button › Solid"]);
same("a lost side is named", lineOf([{ ...fell, where: "Right" }], ", right side ").length, 1);
same("a disabled word is said to be", lineOf([{ ...fell, off: true }], "(disabled)").length, 1);
same("the run counts what it judged, and names a known entry nothing met", [lineOf([fell, contrast(GREY, DARK)], "2 contrasts judged").length, lineOf([], "known entry not met", [{ story: "*Ghost", reason: "gone" }])], [1, ['known entry not met: {"story":"*Ghost","reason":"gone"}']]);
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

end();
