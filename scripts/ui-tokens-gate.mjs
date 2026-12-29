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
// `scripts/lib/ui-tokens-colour.mjs`; its names, and the line each refusal
// prints, are `ui-tokens-colour-words.mjs`. Only `packages/ui/src/tokens/` may
// do these. Read in every web AND `.native.` file of `packages/ui/src`,
// app-shell, report-builder and the payments frontend.
//
//   contrast-math      a ratio, a luminance, a contrast floor or threshold.
//   contrast-call      `inkFor`, `holdContrast`, `readableInk`, `brandPaint`…
//                      when the theme states the ground. DATA_GROUNDS is the
//                      closed list of files whose ground it cannot know (a
//                      photo, a colour that is data); they may call `inkFor`.
//   colour-mix         `alpha`, `darken`, `lighten`, `blend`, `color-mix(`…
//   fixed-ink          black, white or a literal as an ink.
//   role-ink           `main` / `dark` / `light` of a role as an ink, and
//                      `contrastText` with no fill of that role beside it. A
//                      status role's `main` is solved as a word: accepted.
//   brand-ink-ground   `contrastText` / `onFill` / `inkOver([main])` over
//                      anything but that role's solid: glass, a mix, a
//                      gradient, the paper, another role.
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
//   - an ink or a ground that comes out of a function, a prop or another file;
//   - a ground the PARENT paints, or one chosen at run time, under a brand's
//     ink. Only the painted check sees those: the `brand-ink-grounds` test in
//     `packages/ui/src/tokens/__tests__/`;
//   - whether a ground with an unknown name is that brand's solid: not reported;
//   - a name declared twice in one file: it is not followed;
//   - `fill` and `stroke` of an svg as a mark (a literal there is `raw-color`);
//   - `opacity` in CSS text (keyframes, a `styled` template), an animated one,
//     and one on a box whose words are in another component;
//   - a colour inside an `sx` value that another file built;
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
// `origin/main`: a file may lose findings, never gain them. Two deliberate
// ways through: an `exempt` entry (an argued, permanent raw value — the whole
// `file — rule` bucket) is not held to main's count, and a PR that changes the
// SCANNER may raise counts, since what moved is the measure, not the code.
// When main cannot be read at all the gate fails rather than skipping its
// ratchet.
//
// `--update` rewrites the ledger from the tree, keeping each entry's reason.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { checkLedger, readLedger, summarize } from "./lib/exception-ledger.mjs";
import { collectFindings } from "./lib/ui-tokens-collect.mjs";
import { COLOUR_MESSAGES } from "./lib/ui-tokens-colour-words.mjs";

export { collectFindings, scopeFiles } from "./lib/ui-tokens-collect.mjs";
export { RULES, scanSource } from "./lib/ui-tokens-scan.mjs";

const LABEL = "[ui-tokens]";
export const LEDGER_PATH = ".ui-tokens-exceptions.json";
const SCANNER_FILES = [
  "scripts/ui-tokens-gate.mjs", "scripts/lib/ui-tokens-scan.mjs", "scripts/lib/ui-tokens-keys.mjs", "scripts/lib/ui-tokens-collect.mjs",
  "scripts/lib/ui-tokens-relative.mjs", "scripts/lib/ui-tokens-colour.mjs", "scripts/lib/ui-tokens-colour-read.mjs",
  "scripts/lib/ui-tokens-colour-words.mjs", "scripts/lib/ui-tokens-stories.mjs",
];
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
 * main's ledger as key -> count: `{ counts }`, `{ firstRun: true }` when main
 * has none yet, `{ unreachable: true }` when main itself cannot be read — which
 * must not read as "first run", or a failed fetch would switch the ratchet off.
 */
function readBase() {
  // CI checks out one commit; fetch main's tip so the ratchet has something to hold against.
  if (!hasMain()) tryGit(["fetch", "--no-tags", "--depth=1", "origin", "main:refs/remotes/origin/main"]);
  if (!hasMain()) return { unreachable: true };
  const raw = tryGit(["show", `origin/main:${LEDGER_PATH}`]);
  if (raw === null) return { firstRun: true };
  const counts = new Map(Object.keys(JSON.parse(raw)).map(parseFinding).filter(Boolean).map((p) => [p.key, p.count]));
  return { counts };
}

/** Did this branch change the scanner itself? Then a count may rise: the measure moved, not the code. */
const scannerChanged = () => tryGit(["diff", "--quiet", "origin/main", "--", ...SCANNER_FILES]) === null;

function readRawLedger() {
  return existsSync(LEDGER_PATH) ? JSON.parse(readFileSync(LEDGER_PATH, "utf8")) : {};
}

/** Keys whose ledger entry is an argued exemption — not held to main's count. */
function exemptKeys(ledger) {
  return new Set([...ledger].filter(([, e]) => e.kind === "exempt").map(([f]) => parseFinding(f)?.key));
}

function growthFailures(counts, base, exempt) {
  return [...counts]
    .filter(([key, n]) => !exempt.has(key) && n > (base.get(key) ?? 0))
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
  const grew = growthFailures(counts, baseline.counts, exempt);
  if (grew.length > 0 && scannerMoved) {
    return { failures: [], notes: [`the scanner changed on this branch, so ${grew.length} count(s) may rise:\n  ${grew.join("\n  ")}`] };
  }
  return { failures: grew, notes: [] };
}

const SIZE_ADVICE =
  `write the value through the theme (rem(theme, px) / sxRem / ` +
  `rem(theme, theme.breakpoints.values.x) / a palette role; see packages/ui/components-guidelines.md "Density"). ` +
  `An object meant for sx can be named \`…Sx\` or typed SxProps so its spacing units are recognised`;

function unlistedMessage(detail) {
  return (finding) => {
    const { key } = parseFinding(finding);
    const examples = (detail.get(key) ?? []).slice(0, 5).map((d) => `      ${d}`).join("\n");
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
  const grew = baseline.counts && !scannerChanged() ? growthFailures(counts, baseline.counts, exempt) : [];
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
  const { failures, notes, kinds } = verdict({ counts, detail, ledger, baseline: readBase(), scannerMoved: scannerChanged() });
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
