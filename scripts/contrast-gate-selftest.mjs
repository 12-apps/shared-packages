#!/usr/bin/env node
/**
 * Proves the list of scripts/contrast-gate.mjs with no browser: which failures
 * are one line, that the list of what fails today can only shrink, and which
 * stories a change reaches.
 */
import { componentOf, editedComponents, evaluate, failuresOf, inReach, inThemes, lower, reached, shardOf, spread, swapped } from "./lib/contrast-gate-ledger.mjs";

const LABEL = "[contrast-gate selftest]";
let failures = 0;
function same(what, got, expected) {
  const [one, other] = [JSON.stringify(got), JSON.stringify(expected)];
  if (one === other) return;
  failures += 1;
  console.error(`${LABEL} FAIL: ${what}\n    got ${one}\n    expected ${other}`);
}

// ── What is one line of the list ────────────────────────────────────────────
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

if (failures > 0) process.exit(1);
console.log(`${LABEL} ok`);
