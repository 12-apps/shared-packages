// The PURE half of `scripts/contrast-gate.mjs`: what the browsers read becomes
// the lines of `.contrast-exceptions.json`, and the list may only shrink.
//
// A line is `form/Button web — dark, hover ×2, lowest 3.19, set 4f2a9c1e`: a
// component, a platform, a theme and a state, with how many pairs of colours
// fail there, the lowest contrast among them and a hash of the pairs.
//
// WHAT THE HASH PROVES. That the pairs which fail are the very ones the line was
// written for. One fixed and another broken leaves the count as it was; the hash
// is another one, and the run fails. It does not say which pair is new: the run
// prints the pairs it read, with their stories.
//
// WHAT IT DOES NOT. The ink and the ground of a pair are the ones the styles
// state. Where the ground is no one colour (a gradient, a blur, a shadow, a word
// over the edge of its fill or crossed by a neighbour's ring) the contrast is
// read from the pixels, and which pixel is the lowest is up to where the glyphs
// fall: it is held to the number and the line says `varied`. One that already
// fails there may read lower and the line stays as it is; one that reads within a
// hair of the number could pass with one font and fail with another. So the run
// draws every word in the repo's own font, on Linux; on another system these few
// lines can differ.
import { createHash } from "node:crypto";

import { checkLedger } from "./exception-ledger.mjs";
import { TOLERANCE } from "./contrast-compare-verdict.mjs";

const STATES = ["rest", "hover", "focus", "pressed", "click", "all"];
/** Every click is one state of the list; a story that did not open at all is in `all`. */
const kindOf = (state) => STATES.find((one) => one === state.split(" ")[0]) ?? "all";

/** `components/form/Button/Button.test` on the web is of `form/Button web`. */
export const componentOf = ({ platform, file }) => `${file.replace(/^components\//, "").replace(/\/[^/]*$/, "")} ${platform}`;

const LINE = /^((.+? (?:web|native)) — (.+)), (\w+) ×(\d+), lowest ([\d.]+|varied|unread), set (\w+)$/;
function parse(finding) {
  const hit = LINE.exec(finding);
  if (!hit) return null;
  const [, theme, component, , state, count, lowest, set] = hit;
  return { place: `${theme}, ${state}`, theme, component, count: Number(count), lowest: Number.isNaN(Number(lowest)) ? Infinity : Number(lowest), set };
}
const parsed = (findings) => [...findings].map(parse).filter(Boolean);

/**
 * Two words of one ink on one ground are one failure, whatever they say. The ink
 * and the ground are what the styles state: a pixel read off a glyph or a
 * gradient is another one on a machine with other fonts. So is whether any pixel
 * shows a word of its ground's own colour. A story that did not open is its own.
 */
const pairOf = ({ kind, look, on, why, story }) => (look === undefined ? [story, kind, why] : [kind, look, on]).join("|");

const textOf = ({ kind, tag, name, ink, ground, ratio, minimum, why, story, state }) =>
  `${kind ? `${kind} <${tag}> "${name}": ` : ""}${why ?? `${ink} on ${ground} reads ${ratio}, the theme declares ${minimum}`} (${story.split("/").at(-1)}, ${state})`;

function lineOf(place, pairs) {
  const ratios = [...pairs.values()].flatMap(({ stated }) => stated ?? []);
  const unmeasured = [...pairs.values()].some(({ look }) => look !== undefined) ? "varied" : "unread";
  const set = createHash("sha256").update([...pairs.keys()].sort().join("\n")).digest("hex").slice(0, 8);
  return `${place} ×${pairs.size}, lowest ${ratios.length > 0 ? Math.min(...ratios).toFixed(2) : unmeasured}, set ${set}`;
}

/**
 * What fails, as line -> the readings behind it. A pair is said once in a
 * component and a theme: in the first state, in the order above, that shows it.
 */
export function failuresOf(findings) {
  const failing = findings.filter(({ list, verdict }) => list === "unread" || verdict === "fails" || verdict === "unread");
  const places = new Map();
  const said = new Set();
  const inOrder = failing.sort((a, b) => STATES.indexOf(kindOf(a.state)) - STATES.indexOf(kindOf(b.state)));
  for (const one of inOrder) {
    const theme = `${componentOf({ platform: one.platform, file: one.story })} — ${one.theme ?? "every theme"}`;
    const pair = pairOf(one);
    if (said.has(`${theme}|${pair}`)) continue;
    said.add(`${theme}|${pair}`);
    const place = `${theme}, ${kindOf(one.state)}`;
    places.set(place, (places.get(place) ?? new Map()).set(pair, one));
  }
  return new Map([...places].map(([place, pairs]) => [lineOf(place, pairs), [...pairs.values()].map(textOf)]));
}

/** The lines that a run which read only some components can speak of: theirs, and those of a component that is gone (`all` null: it cannot tell). */
export function inReach(ledger, read, all) {
  const mine = (component) => read.has(component) || (all !== null && !all.has(component));
  return new Map([...ledger].filter(([finding]) => mine(parse(finding)?.component)));
}

/** The lines a run that read only some themes can speak of. */
export const inThemes = (ledger, names) => new Map([...ledger].filter(([finding]) => ["every theme", ...names].includes(parse(finding)?.theme.split(" — ")[1])));

/** The components whose lines are not the ones main has. */
export function editedComponents(ledger, base) {
  const differs = (finding) => JSON.stringify(ledger.get(finding)) !== JSON.stringify(base.get(finding));
  return new Set(parsed([...ledger.keys(), ...base.keys()].filter(differs)).map(({ component }) => component));
}

/** Of each component in each theme: how many pairs fail, and the lowest. In which state a pair is first seen may move. */
function themesOf(lines) {
  const out = new Map();
  for (const { theme, count, lowest } of lines) {
    const known = out.get(theme) ?? { count: 0, lowest: Infinity };
    out.set(theme, { count: known.count + count, lowest: Math.min(known.lowest, lowest) });
  }
  return out;
}

/** Themes over what main allows. A line argued in writing (`exempt`) is not held to it. */
function growth(findings, ledger, base) {
  const exempt = new Set(parsed([...ledger].filter(([, { kind }]) => kind === "exempt").map(([finding]) => finding)).map(({ place }) => place));
  const allowed = themesOf(parsed(base.keys()));
  return [...themesOf(parsed(findings).filter(({ place }) => !exempt.has(place)))].flatMap(([theme, now]) => {
    const main = allowed.get(theme) ?? { count: 0, lowest: Infinity };
    if (now.count > main.count) return [`${theme}: ${now.count} pairs on the list, origin/main allows ${main.count}. The list only shrinks`];
    if (now.lowest < main.lowest - TOLERANCE) return [`${theme}: the lowest on the list is ${now.lowest}, origin/main's is ${main.lowest}. The list only shrinks`];
    return [];
  });
}

/** Lines that name other pairs than main's and no fewer of them: allowed, and never in silence. */
export function swapped(ledger, base) {
  const main = new Map(parsed(base.keys()).map((line) => [line.place, line]));
  return parsed(ledger.keys()).filter(({ place, count, set }) => main.has(place) && main.get(place).set !== set && count >= main.get(place).count).map(({ place }) => place);
}

/** Holds what fails against the list, and the list against main's (`null`: main has none yet). */
export function evaluate({ failing, ledger, base, label, ledgerPath }) {
  const unlisted = (finding) => `${finding} is not in ${ledgerPath}:\n${failing.get(finding).map((line) => `      ${line}`).join("\n")}`;
  const { failures, counts } = checkLedger({ findings: new Set(failing.keys()), ledger, label, ledgerPath, unlisted });
  if (base) failures.push(...growth(ledger.keys(), ledger, base));
  return { failures, counts };
}

/** The list rewritten from what fails, each reason kept: `{ next }`, or `{ grew }` when it would rise. */
export function lower({ failing, ledger, base, outOfReach, reason }) {
  const grew = base ? growth(failing.keys(), ledger, base) : [];
  if (grew.length > 0) return { grew };
  const written = new Map([...ledger].map(([finding, entry]) => [parse(finding)?.place, entry]));
  const read = [...failing.keys()].map((finding) => [finding, written.get(parse(finding).place) ?? { kind: "grandfathered", why: reason }]);
  const raw = ({ kind, why }) => (kind === "grandfathered" ? why : { kind, why });
  return { next: Object.fromEntries([...outOfReach, ...read].sort(([a], [b]) => (a < b ? -1 : 1)).map(([finding, entry]) => [finding, raw(entry)])) };
}

const evenly = (list, count) => (count < list.length ? Array.from({ length: count }, (_, i) => list[Math.floor((i * list.length) / count)]) : list);

/** At most `most` of the jobs: the ones `isFirst` says, then an even spread of the others. */
export function spread(jobs, most, isFirst) {
  const first = evenly(jobs.filter(isFirst), most);
  const rest = evenly(jobs.filter((job) => !isFirst(job)), most - first.length);
  const chosen = new Set([...first, ...rest]);
  return { taken: jobs.filter((job) => chosen.has(job)), left: jobs.filter((job) => !chosen.has(job)) };
}

/** Part `2/3` of the jobs: each, longest first, goes to the part with the fewest stories so far. */
export function shardOf(jobs, part) {
  const [mine, of] = part.split("/").map(Number);
  if (!(mine >= 1 && mine <= of)) throw new Error(`--shard ${part}: say it as 2/3`);
  const parts = Array.from({ length: of }, () => ({ stories: 0, jobs: [] }));
  for (const job of [...jobs].sort((a, b) => b.stories - a.stories)) {
    const least = parts.reduce((low, one) => (one.stories < low.stories ? one : low));
    least.stories += job.stories;
    least.jobs.push(job);
  }
  return parts[mine - 1].jobs;
}

/** The story files a change reaches through what they import; all of them when it reaches the page they stand in. */
export function reached({ files, graph, changed, storyPath }) {
  const importers = new Map();
  const stories = new Set(files.map(storyPath));
  const edges = Object.entries(graph).flatMap(([file, imports]) => imports.map((one) => [one, file]));
  for (const [one, file] of edges) importers.set(one, [...(importers.get(one) ?? []), file]);
  const hit = new Set();
  const queue = [...changed];
  while (queue.length > 0) {
    const file = queue.pop();
    if (hit.has(file)) continue;
    hit.add(file);
    // Every story is imported by the bundle's own entry: the way up stops at a story.
    if (!stories.has(file)) queue.push(...(importers.get(file) ?? []));
  }
  return hit.has("<stdin>") ? files : files.filter((file) => hit.has(storyPath(file)));
}
