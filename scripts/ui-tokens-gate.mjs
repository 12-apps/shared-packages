// The ui-tokens gate: every size and colour a `@12-apps/ui` component draws is
// RELATIVE to the theme, so that a density mode is one decision in the theme
// instead of a hunt through 123 components (FUT-2585).
//
// ## Why a gate, and why now
//
// The audit that opened FUT-2585 read the package component by component and
// found 104 of 123 drawing with raw values: 1,269 `NNpx` literals, 246
// hand-typed `rem` literals, 223 hex/rgba colours, and 24 reads of
// `theme.typography`. None of them was a decision anybody made — each was the
// fastest way to get one screen right, and nothing said no. Review had said no
// to single instances for months (FUT-1924, FUT-2558, FUT-2569 are each one
// line), and the count still grew. A class that review cannot hold is a class a
// script has to.
//
// ## WHAT IS FLAGGED — `scripts/lib/ui-tokens-scan.mjs` (the key vocabulary is
// `ui-tokens-keys.mjs`, file discovery and the program `ui-tokens-collect.mjs`)
//
//   raw-color          `#fff`, `rgb[a](…)`, `hsl[a](…)`, a named colour on a
//                      colour key, a hex alpha glued onto a palette value.
//   palette-ramp       `palette.grey[…]` / `palette.common.*` and `sx`'s
//                      `'grey.100'` — a step on a ramp rather than a role.
//                      Legal in `src/tokens/`, where the roles are defined.
//   raw-font-size      any shape below on a FONT size, kept apart so the
//                      type-scale burn-down is countable on its own.
//   raw-length         `px`/`rem`/`pt` in a string or template, `${n}px`,
//                      `n + 'px'`. `0` is allowed, and `1px` only as a
//                      border/outline hairline. `${remPx(…)}px` and
//                      `${FIELD_BORDER_WIDTH}px` are allowed: some sinks
//                      (`IntersectionObserver.rootMargin`) only take px, and
//                      those two are already right in px.
//   raw-number-length  a non-zero number on a length key — including inside
//                      MUI's responsive `{ md: 168 }` / `[40, 60]` — and,
//                      TYPE-AWARE, a number-typed name on one
//                      (`maxWidth: DIALOG_MAX_WIDTH[size]`). In `sx`, spacing
//                      keys are units and `borderRadius` a shape multiple.
//   raw-jsx-size       `size={24}`, `width="20"`, `fontSize={16}` on an element
//                      (SVG shapes inside a viewBox and a grid's column `size`
//                      are not lengths).
//   px-helper          web code calling `px()` — it converts against a fixed
//                      16px and ignores the theme.
//   layout-constant    an UPPER_SNAKE length constant or a length-named
//                      parameter default holding a raw number.
//
// `*.metrics.ts` is scanned for colours only: its numbers are the native
// renderer's dp, and the type-aware rule checks where the web consumes them.
//
// ### Colours: the theme calculates, a component reads (FUT-8228)
//
// `scripts/lib/ui-tokens-colour.mjs`; its names are `ui-tokens-colour-words.mjs`
// and the line each refusal prints `ui-tokens-messages.mjs`. Only `packages/ui/src/tokens/` may
// do these. Read in every web AND `.native.` file of `packages/ui/src`,
// app-shell, report-builder and the payments frontend.
//
//   contrast-math      a ratio, a luminance, a contrast floor or threshold.
//   contrast-call      `inkFor`, `holdContrast`, `readableInk`, `brandPaint`…
//                      when the theme states the ground. DATA_GROUNDS
//                      (`ui-tokens-data-grounds.mjs`) is the
//                      closed list of files whose ground it cannot know (a
//                      photo, a colour that is data); they may call `inkFor`.
//   colour-mix         `alpha`, `darken`, `lighten`, `blend`, `color-mix(`…
//   fixed-ink          black, white or a literal as an ink.
//   role-ink           `main` / `dark` / `light` of a role as an ink, a status
//                      role included (`warning.main` is 3.11 on white in the
//                      default theme), written `${color}.main` or as MUI's
//                      `<Typography color="primary">`, `<IconButton>` or an
//                      unfilled `<Button>` too; and `contrastText` with no
//                      fill of that role under it.
//   brand-ink-ground   `contrastText` / `onFill` / `inkOver([main])` over
//                      anything but that role's solid: glass, a mix, a
//                      gradient, the paper, another role. Where one
//                      condition chooses ink and ground, branch meets branch.
//                      A list (`style={[a, b]}`) is one style; `{ ground, ink }`
//                      and `{ fill, ink }` are a pair; the paint of `&::after`
//                      or `& .part` is not under the words.
//   ground-not-token   a background that is a literal, a mix or a gradient.
//   text-opacity       `opacity` on words, except in the disabled state.
//   passed-colour      a colour in `sx` / `className` / `style` handed to a
//                      ui component by a story or by another component.
//   no-story           an exported component that draws and no story names.
//
// ### WHAT THE COLOUR RULES CANNOT SEE
//
// They read names and shapes in ONE file, with no type checker:
//
//   - an ink or a ground that comes out of a function call, a prop (its default
//     included) or another file;
//   - a ground painted by a component around the ink, or in another file, or
//     chosen at run time, under a brand's ink. Only the painted check sees
//     those: the `brand-ink-grounds` test in `packages/ui/src/tokens/__tests__/`;
//   - two conditions that mean the same and are written differently: the pair is
//     refused, and so is one split over two separate `const` styles;
//   - whether a ground whose VALUE has an unknown name is that brand's solid: not
//     reported. A look object whose ground has another KEY than `ground`, `fill`,
//     `surface`, `…Ground`, `…Fill` or `…Background` counts as having none, and
//     its `contrastText` is refused;
//   - a style that a call answers (`StyleSheet.compose`, `useMemo`): what it paints
//     is not seen, so a `contrastText` over that alone is refused;
//   - which part of a native style object holds the words: in `{ root, sheen, label }`
//     every sibling's paint counts, so an ornament's refuses the label's ink;
//   - a ground painted inside `@media` or a breakpoint, or under a selector built
//     from a variable;
//   - a ground painted under an ancestor selector (`'.Mui-selected &'`);
//   - words laid on a part (`& .part`) by a style written elsewhere, and a MUI
//     element that paints a role with no `color` prop, or whose `variant` comes
//     from a prop or a spread;
//   - a name declared twice in one file: it is not followed;
//   - a colour in CSS text (a `styled` template, `var(--mui-palette-…)`,
//     `filter: brightness()`), or a hex alpha added with `+`;
//   - luminance maths with neither a known name nor the known weights;
//   - `fill` and `stroke` of an svg as a mark (a literal there is `raw-color`);
//   - `opacity` in CSS text (keyframes, a `styled` template), as a prop, an
//     animated one, and one on a box whose words are in another component;
//   - a colour inside an `sx` value that another file built, and one a story
//     passes below the top level of `args`;
//   - a story that names a component and does not draw its states, and a
//     component no `index` file exports with `from`;
//   - a package outside the four folders above.
//
// ## THE RATCHET
//
// `.ui-tokens-exceptions.json`, one entry per `file — rule ×count`, read
// through `scripts/lib/exception-ledger.mjs`. The scope is whole folders, so a
// new file is read, and held to zero, with nobody listing it. An unlisted finding fails, a
// stale entry fails, and every count is held against the ledger on
// `origin/main`: a file may lose findings, never gain them. Splitting a file is
// not a gain: a NEW file may hold what its own folder
// lost, rule by rule, and never one more. Two deliberate
// ways through: an `exempt` entry (an argued, permanent raw value — the whole
// `file — rule` bucket) is not held to main's count, and a PR that changes the
// SCANNER may raise counts, since what moved is the measure, not the code
// (`ui-tokens-scanner-changed.mjs`: a comment, a message, a data ground or this
// file does not).
// When main cannot be read at all the gate fails rather than skipping its
// ratchet.
//
// `--update` rewrites the ledger from the tree, keeping each entry's reason.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";

import { checkLedger, readLedger, summarize } from "./lib/exception-ledger.mjs";
import { collectFindings } from "./lib/ui-tokens-collect.mjs";
import { COLOUR_MESSAGES, SIZE_ADVICE } from "./lib/ui-tokens-messages.mjs";
import { scannerChanged } from "./lib/ui-tokens-scanner-changed.mjs";

export { collectFindings, scopeFiles } from "./lib/ui-tokens-collect.mjs";
export { RULES, scanSource } from "./lib/ui-tokens-scan.mjs";

const LABEL = "[ui-tokens]";
export const LEDGER_PATH = ".ui-tokens-exceptions.json";
const SIZE_REASON = "grandfathered: raw value that predates the gate (FUT-2585)";
const COLOUR_REASON = "grandfathered: a colour decided outside the theme before the check (FUT-8228)";
const ruleOf = (key) => key.split(" — ").at(-1);
const defaultReason = (key) => (ruleOf(key) in COLOUR_MESSAGES ? COLOUR_REASON : SIZE_REASON);

export const findingOf = (key, count) => `${key} ×${count}`;
export const parseFinding = (finding) => {
  const m = /^(.*) ×(\d+)$/.exec(finding);
  return m ? { key: m[1], count: Number(m[2]) } : null;
};

const git = (args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const tryGit = (args) => { try { return git(args); } catch { return null; } };
const hasMain = () => tryGit(["rev-parse", "--verify", "--quiet", "origin/main^{commit}"]) !== null;

/**
 * main's ledger as key -> count, the keys it exempts, and the files main has
 * that this tree edited: `{ counts, exempt, edited }`, `{ firstRun: true }` when main
 * has none yet, `{ unreachable: true }` when main itself cannot be read — which
 * must not read as "first run", or a failed fetch would switch the ratchet off.
 */
function readBase() {
  // CI checks out one commit; fetch main's tip so the ratchet has something to hold against.
  if (!hasMain()) tryGit(["fetch", "--no-tags", "--depth=1", "origin", "main:refs/remotes/origin/main"]);
  if (!hasMain()) return { unreachable: true };
  const raw = tryGit(["show", `origin/main:${LEDGER_PATH}`]);
  if (raw === null) return { firstRun: true };
  const entries = Object.entries(JSON.parse(raw)).map(([f, e]) => ({ ...parseFinding(f), exempt: e?.kind === "exempt" })).filter((e) => e.key);
  const edited = tryGit(["diff", "--name-only", "--diff-filter=M", "origin/main"]);
  if (edited === null) return { unreachable: true };
  return {
    counts: new Map(entries.map((e) => [e.key, e.count])),
    exempt: new Set(entries.filter((e) => e.exempt).map((e) => e.key)),
    edited: new Set(edited.split("\n")),
  };
}

const readMain = (path) => tryGit(["show", `origin/main:${path}`]);
const readHere = (path) => (existsSync(path) ? readFileSync(path, "utf8") : null);
const scannerMoved = () => scannerChanged(readMain, readHere);

function readRawLedger() {
  return existsSync(LEDGER_PATH) ? JSON.parse(readFileSync(LEDGER_PATH, "utf8")) : {};
}

/** Keys whose ledger entry is an argued exemption — not held to main's count. */
function exemptKeys(ledger) {
  return new Set([...ledger].filter(([, e]) => e.kind === "exempt").map(([f]) => parseFinding(f)?.key));
}

const fileOf = (key) => key.slice(0, key.lastIndexOf(" — "));
/** One rule inside one folder: what a file split moves findings within. */
const folderRule = (key) => `${dirname(fileOf(key))} — ${ruleOf(key)}`;

function sumByFolder(counts, exempt) {
  const sums = new Map();
  for (const [key, n] of counts) if (!exempt.has(key)) sums.set(folderRule(key), (sums.get(folderRule(key)) ?? 0) + n);
  return sums;
}

/**
 * Whether a finding only moved: the file is new (main's ledger does not name it,
 * and it is no file of main's edited here), and the folder holds no more of the
 * rule than on main. What main or this branch exempts pays for nothing.
 */
function movedOnly(counts, { counts: base, exempt: argued = new Set(), edited = new Set() }, exempt) {
  const old = new Set([...[...base.keys()].map(fileOf), ...edited]);
  const [now, before] = [sumByFolder(counts, exempt), sumByFolder(base, new Set([...argued, ...exempt]))];
  return (key) => !old.has(fileOf(key)) && now.get(folderRule(key)) <= (before.get(folderRule(key)) ?? 0);
}

function growthFailures(counts, baseline, exempt) {
  const base = baseline.counts;
  const moved = movedOnly(counts, baseline, exempt);
  return [...counts]
    .filter(([key, n]) => !exempt.has(key) && n > (base.get(key) ?? 0) && !moved(key))
    .map(([key, n]) => `${key}: ${n} findings, origin/main allows ${base.get(key) ?? 0} — the ledger only shrinks`);
}

function ratchet(counts, baseline, exempt, scannerMoved) {
  if (baseline.unreachable) {
    return { failures: [`origin/main could not be read (fetch failed?) — the shrink-only check cannot run, and a gate ` +
      `that silently skips its ratchet is not a gate. Fetch main (git fetch origin main) and re-run.`], notes: [] };
  }
  if (baseline.firstRun) {
    return { failures: [], notes: [`no ${LEDGER_PATH} on origin/main to hold the counts against (first run).`] };
  }
  const grew = growthFailures(counts, baseline, exempt);
  if (grew.length > 0 && scannerMoved) {
    return { failures: [], notes: [`the scanner changed on this branch, so ${grew.length} count(s) may rise:\n  ${grew.join("\n  ")}`] };
  }
  return { failures: grew, notes: [] };
}

function unlistedMessage(detail) {
  return (finding) => {
    // Every line, never the first few: a cut hid the one that was just added.
    const { key } = parseFinding(finding);
    const examples = (detail.get(key) ?? []).map((d) => `      ${d}`).join("\n");
    return `${finding} is not in ${LEDGER_PATH} — ${COLOUR_MESSAGES[ruleOf(key)] ?? SIZE_ADVICE}. ` +
      `If the count only FELL, run \`node scripts/ui-tokens-gate.mjs --update\`:\n${examples}`;
  };
}

/** The whole decision, with nothing read from disk or git, so the self-test can hold it. */
export function verdict({ counts, detail, ledger, baseline, scannerMoved }) {
  const findings = new Set([...counts].map(([k, n]) => findingOf(k, n)));
  const { failures, counts: kinds } = checkLedger({
    findings, ledger, label: LABEL, ledgerPath: LEDGER_PATH, unlisted: unlistedMessage(detail),
  });
  const held = ratchet(counts, baseline, exemptKeys(ledger), scannerMoved);
  return { failures: [...failures, ...held.failures], notes: held.notes, kinds };
}

function update(counts) {
  const baseline = readBase();
  const previous = readRawLedger();
  const exempt = exemptKeys(readLedger(LEDGER_PATH, { existsSync, readFileSync }));
  const grew = baseline.counts && !scannerMoved() ? growthFailures(counts, baseline, exempt) : [];
  if (grew.length > 0) {
    console.error(`${LABEL} --update refuses to raise a count above origin/main:\n  ${grew.join("\n  ")}`);
    process.exit(1);
  }
  const reasons = new Map(Object.entries(previous).map(([f, v]) => [parseFinding(f)?.key, v]));
  const next = Object.fromEntries([...counts].sort(([a], [b]) => a.localeCompare(b))
    .map(([k, n]) => [findingOf(k, n), reasons.get(k) ?? defaultReason(k)]));
  writeFileSync(LEDGER_PATH, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`${LABEL} wrote ${LEDGER_PATH}: ${counts.size} entries, ${[...counts.values()].reduce((a, b) => a + b, 0)} findings.`);
}

function check(counts, detail) {
  const ledger = readLedger(LEDGER_PATH, { existsSync, readFileSync });
  const { failures, notes, kinds } = verdict({ counts, detail, ledger, baseline: readBase(), scannerMoved: scannerMoved() });
  for (const note of notes) console.log(`${LABEL} note: ${note}`);
  if (failures.length > 0) {
    console.error(`${LABEL} ${failures.length} failure(s):\n\n${failures.map((f) => `  - ${f}`).join("\n\n")}`);
    process.exit(1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  console.log(summarize({
    label: LABEL, total, noun: "raw sizes/colours", counts: kinds,
    burndown: "each PR that converts a component deletes or lowers its entries",
  }));
}

function main() {
  const { counts, detail } = collectFindings(process.cwd());
  if (process.argv.includes("--update")) update(counts);
  else check(counts, detail);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
