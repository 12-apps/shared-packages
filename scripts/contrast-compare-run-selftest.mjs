#!/usr/bin/env node
/**
 * Proves the run of scripts/contrast-compare.mjs with no browser: the visit of a
 * story, the reading of a file, the browsers it is handed to, the options and
 * the exit code, each with stand-ins; and what the page reads, in jsdom. One
 * case a rule: the run may never say PASS of what got worse or was not read.
 */
import { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { BLACK, BOX, checks, GREY, inside, LETTER, picture, png, WHITE } from "./contrast-compare-fixtures.mjs";
import { readFile } from "./lib/contrast-compare-file.mjs";
import { readOptions } from "./lib/contrast-compare-options.mjs";
import { jobsOf, main, readAll } from "./lib/contrast-compare-run.mjs";

const { same, end } = checks("contrast-compare run selftest");
const HERE = dirname(fileURLToPath(import.meta.url));

// ── A story, on two sides that answer what a case says ──────────────────────
const LIGHT = { name: "light", mode: "light" };
const word = { at: "0", tag: "span", name: "New", kind: "text", rect: BOX, ink: [...BLACK, 1], opacity: 1, under: [0, 0, 0, 0], covers: ["0|ink"] };
const inkRow = (ink) => ({ at: "0", tag: "span", name: "New", paint: { ink } });
const button = (name, more = {}) => ({ at: "0.1", name, like: "button", ...more });

const PLAIN = {
  names: ["Solid"], hash: "same", painted: 1, items: [word], rows: [inkRow("black")], ink: BLACK, ground: WHITE,
  controls: [], mountErrors: [], actErrors: [], sweepErrors: [], missed: 0, gone: false, minimum: { text: 4.5, large: 3, nonText: 3 },
};

/** One side. `answers` states what differs from a page with one black word, painted alike in every state. */
function side(answers = {}) {
  const now = { hidden: false, calls: [] };
  const given = { ...PLAIN, ...answers };
  const { names, painted, items, rows, ink, ground, controls, mountErrors, actErrors, sweepErrors, missed, gone, minimum } = given;
  const hashNow = () => (typeof given.hash === "function" ? given.hash(now.calls) : given.hash);
  const page = {
    names: () => names,
    mount: () => mountErrors,
    sweep: (themes) => themes.map(() => ({ hash: hashNow(), painted, errors: sweepErrors })),
    theme: () => [],
    items: () => items,
    extent: () => 30,
    rows: () => rows,
    minimum: () => minimum,
    hide: (words) => void (now.hidden = words),
    mark: () => given.mark ?? controls.length,
    controls: () => controls,
    act: () => ({ done: !gone, errors: actErrors }),
    palette: () => ({ primary: { main: "#000" } }),
  };
  const shot = () => png(picture(40, 30, (x, y) => (!now.hidden && LETTER(x, y) ? ink : inside(x, y) ? ground : WHITE))).toString("base64");
  const replies = { "Page.captureScreenshot": () => ({ data: shot() }), "DOM.getDocument": () => ({ root: { nodeId: 1 } }), "DOM.querySelectorAll": () => ({ nodeIds: [] }) };
  return {
    calls: now.calls,
    page: { viewportSize: () => ({ width: 40, height: 30 }), evaluate: async () => missed },
    cdp: { send: async (method) => replies[method]?.() },
    call: async (name, ...args) => {
      now.calls.push([name, ...args]);
      return page[name](...args);
    },
  };
}

/** What a file with these two sides sends and counts. */
async function read(a, b, { states = ["rest"], job = {}, open } = {}) {
  const sent = [];
  const sides = [side(a), side(b)];
  const options = { themes: [LIGHT], states };
  const send = (kind, value) => sent.push({ kind, ...value });
  const count = await readFile({ platform: "web", file: "form/Button.stories.tsx", ...job }, { open: open ?? (async () => ({ sides, close: async () => undefined })), options, send });
  const clicked = sides.map(({ calls }) => calls.filter(([name, kind]) => name === "act" && kind === "click").map(([, , at]) => at));
  const seen = sides[0].calls.filter(([name]) => name === "act").map(([, kind]) => kind);
  return { sent, count, clicked, seen };
}
const told = async (...given) => (await read(...given)).sent.map(({ list, state, why, verdict, property, what, fault }) => [list, state, why ?? verdict ?? property, ...(what ? [what] : []), ...(fault ? ["fault"] : [])]);

same("a scene painted alike is counted, with what it shows, and never pictured", [(await read({}, {})).count, await told({}, {})], [{ stories: 1, scenes: 1, painted: 1, pictured: 0, late: 0, sameControl: 0 }, []]);
const pale = { hash: "other", ink: [200, 200, 200], items: [{ ...word, ink: [200, 200, 200, 1] }], rows: [inkRow("rgb(200, 200, 200)")] };
same("a word B pales is judged and handed on", await told({}, pale), [["painted", "rest", "ink"], ["contrast", "rest", "below-min"]]);
same("its colour is covered by that reading", (await read({}, pale)).sent[0].covered, true);
same("a word that left its chip is judged though it is painted the same", await told({ ink: WHITE, ground: BLACK, items: [{ ...word, ink: [...WHITE, 1] }] }, { hash: "moved", ink: WHITE, items: [{ ...word, ink: [...WHITE, 1], reckoned: WHITE }] }), [["contrast", "rest", "below-min"], ["unread", "rest", "A: read; B: no pixel shows it", 'text <span> "New"']].toReversed().toSorted((a) => (a[0] === "contrast" ? -1 : 1)));
same("a scene that only moved is pictured, and counted as read alike", [(await read({}, { hash: "moved" })).count.late, (await read({}, { hash: "moved" })).count.pictured, await told({}, { hash: "moved" })], [1, 1, []]);
same("a word on one side only is told, and an edge too", await told({ hash: "one" }, { items: [{ ...word, kind: "edge", part: "Top", sides: ["Top"], width: 1 }] }), [["unread", "rest", "on A only", 'text <span> "New"'], ["painted", "rest", "edge on B only"]]);
same("a declared number decides", await told({ hash: "one", ink: [80, 80, 80], items: [{ ...word, ink: [80, 80, 80, 1] }] }, { ink: GREY, items: [{ ...word, ink: [...GREY, 1] }], minimum: { text: 7, large: 4.5, nonText: 3 } }), [["contrast", "rest", "below-min"]]);
same("a story blank on one side, or on both, is told and not counted", [await told({}, { painted: 0 }), await told({ painted: 0 }, { painted: 0 }), (await read({ painted: 0 }, { painted: 0 })).count.stories], [[["unread", "rest", "painted nothing on B"]], [["unread", "rest", "painted nothing on A and B"]], 0]);
same("so is one on the other side, and one of a single theme", [await told({ mountErrors: ["no map"] }, {}), await told({}, { sweepErrors: ["no ink"] })], [[["unread", "rest", "threw on A: no map", "fault"]], [["unread", "rest", "threw on B: no ink", "fault"]]]);
same("a throw is a fault, and its story is not counted as read", [await told({}, { mountErrors: ["no map\nat x"] }), (await read({}, { mountErrors: ["no map"] })).count.stories], [[["unread", "rest", "threw on B: no map at x", "fault"]], 0]);
const throwing = (...texts) => ({ mountErrors: texts });
same("two sides that threw otherwise are told with both texts, whole", [await told(throwing("old text"), throwing("new text")), await told(throwing("no"), throwing("no", "nor that"))], [[["unread", "rest", "threw on A: old text; on B: new text", "fault"]], [["unread", "rest", "threw on A: no; on B: no | nor that", "fault"]]]);
const [likeA, likeB] = [{ ...throwing("no", "nor that"), sweepErrors: ["no", "nor that"] }, { ...throwing("nor that", "no", "no"), sweepErrors: ["nor that", "no"] }];
same("two that threw the same are told once, no fault, and what they show is read", [await told(likeA, likeB), (await read(likeA, { ...likeB, ...pale })).sent.at(-1).verdict], [[["unread", "rest", "threw the same on A and B: no | nor that"]], "below-min"]);

const ALL = { states: ["rest", "hover", "focus", "pressed", "click"] };
const one = { controls: [button("Open")] };
same("every state asked for is read", (await read(one, one, ALL)).seen, ["hover", "focus", "pressed", "click"]);
same("and none that was not", (await read(one, one, { states: ["rest", "focus"] })).seen, ["focus"]);
const worseWhen = (kind) => ({ ...one, ...pale, hash: (calls) => (calls.some(([name, what]) => name === "act" && what === kind) ? "other" : "same") });
same("a scene that is worse in one state only is told", await Promise.all(["hover", "focus", "pressed"].map(async (state) => (await told(one, worseWhen(state), { states: [state] })).at(-1))), [["contrast", "hover", "below-min"], ["contrast", "focus", "below-min"], ["contrast", "pressed", "below-min"]]);
same("and one worse once clicked", (await told(one, worseWhen("click"), { states: ["click"] })).at(-1), ["contrast", "click Open", "below-min"]);
same("a throw of a state is a fault", await told(one, { ...one, actErrors: ["no"] }, { states: ["hover"] }), [["unread", "hover", "threw on B: no", "fault"]]);
const rejects = { ...one, actErrors: ["on purpose"], sweepErrors: [] };
same("one of both sides is told in its state, and what that state shows is still judged", await told(rejects, { ...worseWhen("click"), actErrors: ["on purpose"] }, { states: ["click"] }).then((all) => [all[0], all.at(-1)]), [["unread", "click Open", "threw the same on A and B: on purpose"], ["contrast", "click Open", "below-min"]]);
const always = { ...one, mountErrors: ["no"], actErrors: ["no"], sweepErrors: ["no"] };
const alwaysRead = await read(always, always, ALL);
same("the states after it are read, and each is told once", [alwaysRead.seen, alwaysRead.sent.map(({ state }) => state)], [["hover", "focus", "pressed", "click"], ["rest", "hover", "focus", "pressed", "click", "click Open"]]);
same("a state that shows what rest showed is not pictured again", (await read(one, { ...one, hash: "moved" }, { states: ["rest", "hover"] })).count.pictured, 1);
same("a control not reached, or one more on a side, is told", await told(one, { ...one, mark: 2, missed: 1 }, { states: ["hover"] }), [["unread", "hover", "1 controls on A, 2 on B"], ["unread", "hover", "not reached on 0 controls of A, 1 of B"]]);

const three = { names: ["Plain", "Glass", "Gradient"], controls: [button("Open")] };
same("the same button of another story is clicked again", (await read(three, three, { states: ["click"] })).clicked, [["0.1", "0.1", "0.1"], ["0.1", "0.1", "0.1"]]);
const twins = { controls: [button("Open"), button("Close", { at: "0.2" })] };
const twinRead = await read(twins, twins, { states: ["click"] });
same("a twin in the same story is counted, not clicked", [twinRead.clicked[0], twinRead.count.sameControl], [["0.1"], 1]);
same("two controls alike on one side only are no twins", (await read(twins, { controls: [button("Open"), button("Close", { at: "0.2", like: "other" })] }, { states: ["click"] })).clicked[0], ["0.1", "0.2"]);
same("a control only one side has is told", await told(one, { controls: [button("Save", { at: "0.3" })] }, { states: ["click"] }), [["unread", "click Open", "the control is on A only"], ["unread", "click Save", "the control is on B only"]]);
same("a control that moved is clicked where each side has it", (await read(one, { controls: [button("Open", { at: "0.7" })] }, { states: ["click"] })).clicked, [["0.1"], ["0.7"]]);
same("a control gone when its turn comes is told", await told(one, { ...one, gone: true }, { states: ["click"] }), [["unread", "click Open", "the control was gone on B"]]);

// ── A file ──────────────────────────────────────────────────────────────────
same("a story one side lacks is told, whichever side", await told({ names: ["Solid", "Old"] }, { names: ["Solid", "New"] }), [["unread", "rest", "the story is on A only"], ["unread", "rest", "the story is on B only"]]);
same("and only what both have is read", (await read({ names: ["Solid", "Old"] }, { names: ["Solid"] })).count.stories, 1);
same("a file with no story is told", await told({ names: [] }, { names: [] }), [["unread", "all", "the file has no story"]]);
const broken = { get hash() { return () => { throw new Error("lost"); }; } };
let closed = 0;
await readFile({ platform: "web", file: "a" }, { open: async () => ({ sides: [side(broken), side()], close: async () => void (closed += 1) }), options: { themes: [LIGHT], states: ["rest"] }, send: () => undefined });
same("its browser is closed, whatever happened in it", closed, 1);
same("a file that does not open is a fault", await told({}, {}, { open: async () => Promise.reject(new Error("refused\nx")) }), [["unread", "all", "the file did not open: refused", "fault"]]);
same("a story the reader stops on is a fault, and not counted", [await told(broken, {}), (await read(broken, {})).count.stories], [[["unread", "all", "the reader stopped: lost", "fault"]], 0]);
same("the palettes are read when they are asked for", [(await read({}, {}, { job: { palettes: true } })).sent.map(({ kind }) => kind), (await read({}, {})).sent], [["palettes"], []]);

// ── The browsers ────────────────────────────────────────────────────────────
const JOBS = ["a", "b", "c"].map((file) => ({ platform: "web", file: `${file}.stories.tsx` }));
/** A browser that lives as `lives` says: how many files it finishes, 0 for one that never starts. */
function browser(lives, handed) {
  const child = new EventEmitter();
  let left = lives;
  child.send = (job) => {
    handed.push(job && [job.file[0], job.palettes]);
    if (!job) return setImmediate(() => child.emit("exit", 0));
    // A browser may both fail and end: one death, told once.
    if (left === 1) return setImmediate(() => child.emit("exit", null, "SIGKILL") && child.emit("error", new Error("closed")));
    left -= 1;
    return setImmediate(() => {
      child.emit("message", { kind: "palettes", value: [job.file[0]] });
      child.emit("message", { kind: "finding", value: { story: job.file } });
      child.emit("message", { kind: "done", value: { stories: 2, scenes: 4, painted: 1, pictured: 1, late: 1, sameControl: 1 } });
    });
  };
  setImmediate(() => (lives === 0 ? child.emit("error", new Error("no such file")) && child.emit("exit", 1) : child.emit("message", { kind: "ready" })));
  return child;
}
async function browsers(...lives) {
  const [found, handed] = [[], []];
  const { count, palettes } = await readAll(JOBS, { workers: 1, start: () => browser(lives.shift() ?? 0, handed), onFinding: ({ story, why, fault }) => found.push(why ? [story, why, fault] : story) });
  return { found, handed, stories: count.stories, palettes };
}
const sound = await browsers(9);
same("every file is handed out, and what it counted and found is kept", [sound.found, sound.stories], [JOBS.map(({ file }) => file), 6]);
same("the palettes are asked for until they came, once", [sound.handed, sound.palettes], [[["a", true], ["b", false], ["c", false], null], ["a"]]);
const LOST = (file, why) => [`${file} › *`, why, true];
same("a browser that dies names its file, and another reads the rest", (await browsers(1, 9)).found, [LOST("a", "the browser stopped (SIGKILL)"), "b.stories.tsx", "c.stories.tsx"]);
same("a browser that never starts leaves no file in silence", await browsers(0), { found: ["a", "b", "c"].map((file) => LOST(file, "no browser was left to read it (no such file)")), handed: [], stories: 0, palettes: null });
same("nor does one that dies with none to follow it", (await browsers(1, 0)).found, [LOST("a", "the browser stopped (SIGKILL)"), ...["b", "c"].map((file) => LOST(file, "no browser was left to read it (no such file)"))]);

// ── The options, the files and the exit ─────────────────────────────────────
const out = mkdtempSync(join(tmpdir(), "contrast-compare-run-"));
const tree = (name, files) => {
  const src = join(out, name, "packages/ui/src/form");
  mkdirSync(src, { recursive: true });
  files.forEach((file) => writeFileSync(join(src, `${file}.stories.tsx`), ""));
  writeFileSync(join(out, name, "packages/ui/entries.native.json"), "{}");
  return { dir: join(out, name), name };
};
const trees = [tree("one", ["Button", "Old"]), tree("two", ["Button", "New"])];
const refusal = (run) => {
  try {
    run();
    return "";
  } catch (error) {
    return error.message;
  }
};
const wrong = [["--workers", "0"], ["--workers", "three"], ["--workers", "1.5"], ["--text", "7x"], ["--text", "0"], ["--text", "22"], ["--platform", "webb"], ["--platform", ","], ["--states", "hovered"]];
same("an option that makes no sense is refused", wrong.map((given) => refusal(() => readOptions(["--a", ".", ...given])).startsWith(given[0])), wrong.map(() => true));
same("so is a run with no tree to compare with", refusal(() => readOptions([])), "--a <ref|dir> is missing");
const entry = join(out, "known.json");
writeFileSync(entry, '[{ "stroy": "*", "what": "*", "reason": "x" }]');
same("a known entry is refused before anything is read", refusal(() => readOptions(["--a", ".", "--known", entry])).includes('"stroy"'), true);
writeFileSync(entry, '[{ "name": "sea" }]');
same("so is a brand with no colour", refusal(() => readOptions(["--a", ".", "--seeds", entry])), "--seeds: entry 1 needs a name and a colour");
writeFileSync(entry, '[{ "primary": "#024" }]');
same("or with no name", refusal(() => readOptions(["--a", ".", "--seeds", entry])), "--seeds: entry 1 needs a name and a colour");
writeFileSync(entry, '[{ "name": "sea", "primary": "#024", "night": { "primary": "#8ac" } }]');
const themed = readOptions(["--a", ".", "--text", "7", "--seeds", entry], {}).themes;
same("each number and each brand is a pass by day and by night", themed.map(({ name, text, primary }) => [name, text ?? primary]), [["light", undefined], ["dark", undefined], ["light-7", 7], ["dark-7", 7], ["sea-light", "#024"], ["sea-dark", "#8ac"]]);

const alone = [];
const { jobs, bundles } = jobsOf({ platforms: ["web"], only: [] }, trees, ({ story, why }) => alone.push([story, why]));
same("a file on one tree only is told, and the others are read", [jobs, alone, bundles.map(({ side: letter, files }) => [letter, files.length])], [[{ platform: "web", file: "form/Button.stories.tsx" }], [["form/Old › *", "the file is on A only"], ["form/New › *", "the file is on B only"]], [["A", 2], ["B", 2]]]);
same("one folder that matches nothing is refused beside one that does", refusal(() => jobsOf({ platforms: ["web"], only: ["form/Button", "form/Buton"] }, trees, () => undefined)), "--only: no story file matches form/Buton");
same("so are two trees with no file in common", refusal(() => jobsOf({ platforms: ["web"], only: ["form/Old"] }, trees, () => undefined)), "no story file is on both trees");

async function exitOf(value, finding, lives = 1) {
  const said = [];
  const start = () => {
    const child = new EventEmitter();
    child.send = (job) => {
      if (!job) return setImmediate(() => child.emit("exit", 0));
      if (finding) child.emit("message", { kind: "finding", value: finding });
      return setImmediate(() => child.emit("message", { kind: "done", value }));
    };
    setImmediate(() => (lives ? child.emit("message", { kind: "ready" }) : child.emit("exit", 1)));
    return child;
  };
  const parts = { openTree: () => trees[0], bundle: async () => undefined, serve: async () => ({ url: "", close: () => undefined }), start, say: (text) => said.push(text), complain: (text) => said.push(text) };
  const code = await main(["--a", "one", "--only", "form/Button", "--platform", "web", "--out", join(out, "run")], parts);
  return [code, /^(PASS|FAIL)$/m.exec(said.join("\n"))?.[1], said.at(-1).includes("no story was read")];
}
const counted = { stories: 1, scenes: 1, painted: 1, pictured: 0, late: 0, sameControl: 0 };
const worse = { list: "unread", platform: "web", story: "form/Button › Solid", state: "rest", why: "no pixel shows it" };
same("the exit is 0 when nothing is found, 1 when something is, 2 when no story was read", [await exitOf(counted), await exitOf(counted, worse), await exitOf({ ...counted, stories: 0 }), await exitOf(counted, undefined, 0)], [[0, "PASS", false], [1, "FAIL", false], [2, "PASS", true], [2, "FAIL", true]]);
same("every finding is written down", JSON.parse(readFileSync(join(out, "run/findings.ndjson"), "utf8").split("\n")[0]).why, "no browser was left to read it (1)");
let shut = 0;
const failing = { openTree: () => trees[0], bundle: async () => undefined, serve: async () => ({ url: "", close: () => void (shut += 1) }), start: () => { throw new Error("no fork"); }, say: () => undefined, complain: () => undefined };
const ended = await main(["--a", "one", "--only", "form/Button", "--platform", "web", "--out", join(out, "run")], failing).catch(({ message }) => message);
same("the server is closed when the reading fails", [shut, ended], [1, 2]);
const command = spawnSync(process.execPath, [join(HERE, "contrast-compare.mjs")], { encoding: "utf8" });
same("the command ends with the run's own code", [command.status, command.stderr.trim()], [2, "[contrast-compare] --a <ref|dir> is missing"]);
rmSync(out, { recursive: true });

end();
