#!/usr/bin/env node
// Proves the ui-tokens gate BITES (FUT-2585).
//
// "0 new findings" has two causes that look identical from outside: the
// package is clean, or the scanner stopped seeing. So every rule has a
// fixture that breaks it and must be flagged, and one file that does the same
// jobs through the theme and must come back clean — a gate that cries wolf is
// broken in the other direction, and gets exempted wholesale.
//
// The fixtures are inline source handed to the gate's own `scanSource`, under
// a pretend path inside `packages/ui/src/components`, so there is no fixture
// directory for knip, ESLint or tsc to trip over. The colour rules' fixtures are
// `lib/ui-tokens-selftest-colour.mjs`; the trees that must be on disk are
// `lib/ui-tokens-selftest-tree.mjs`, written to a temporary folder and removed.
import { existsSync, readFileSync } from "node:fs";

import ts from "typescript";

import { COLOUR_RULES } from "./lib/ui-tokens-colour-words.mjs";
import { COLOUR_MESSAGES } from "./lib/ui-tokens-messages.mjs";
import { SCANNER_FILES, scannerChanged } from "./lib/ui-tokens-scanner-changed.mjs";
import { colourFailures } from "./lib/ui-tokens-selftest-colour.mjs";
import { doorFailures, findingsOfNewTree, treeFailures, splitFailures } from "./lib/ui-tokens-selftest-tree.mjs";
import {
  findingOf,
  parseFinding,
  RULES,
  scanSource,
  scopeFiles,
  verdict,
} from "./ui-tokens-gate.mjs";

const AS = "packages/ui/src/components/form/Selftest/Selftest.tsx";
const AS_METRICS = "packages/ui/src/components/form/Selftest/Selftest.metrics.ts";

const VIOLATIONS = {
  "raw-color": [
    `const a = { color: '#fff' };`,
    `const b = { boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.2)' };`,
    `const c = { backgroundColor: 'white' };`,
    "const d = (theme) => ({ background: `${theme.palette.primary.main}0A` });",
  ],
  "palette-ramp": [
    `const a = (theme) => theme.palette.grey[300];`,
    `const b = (theme) => theme.palette.common.black;`,
    `const c = <Box sx={{ bgcolor: 'grey.100', color: 'common.white' }} />;`,
    `const d = (theme) => theme.palette['grey'][100];`,
  ],
  "raw-font-size": [
    `const a = { fontSize: '0.875rem' };`,
    `const b = <Box sx={{ fontSize: 13 }} />;`,
    `const c = { font: '500 13px Roboto' };`,
    `const d = <Box sx={{ fontSize: { xs: '14px', md: 16 } }} />;`,
  ],
  "raw-length": [
    `const a = { padding: '6px 12px' };`,
    `const e = { borderRadius: '1px' };`,
    "const f = (n) => ({ rootMargin: `${n}px` });",
    `const g = (n) => ({ width: n + 'px' });`,
    `const h = { margin: '10pt' };`,
    `const i = { outlineOffset: '1px' };`,
    `const b = { boxShadow: '0 1px 3px transparent' };`,
    "const c = (n) => ({ width: `${n}px` });",
    `const d = { '@media (max-width: 360px)': { display: 'none' } };`,
  ],
  "raw-number-length": [
    `const A = styled('div')({ gap: 8, padding: 12 });`,
    `const b = <Box sx={{ width: 40, top: 4 }} />;`,
    `const c = <div style={{ marginRight: 8 }} />;`,
    `const METRICS = { rowHeight: 36, panelWidth: 340 };`,
    `const d = <Box sx={{ minWidth: { md: 168 }, width: [40, 60] }} />;`,
    `const e = <Box sx={{ borderTopLeftRadius: 8 }} />;`,
    `const f = { paddingInlineStart: 12, insetInlineStart: 4 };`,
    `const g = (c) => ({ width: c ? 280 : 'auto', maxWidth: c ? 'none' : 384 });`,
    `function grow(styles) { styles.height += 40; }`,
    `const h = (c) => <Box sx={{ left: c ? 4 : '50%' }} />;`,
  ],
  "raw-jsx-size": [
    `const a = <CircularProgress size={20} />;`,
    `const b = <Skeleton height={28} />;`,
    `const c = <svg width="20" height="20" viewBox="0 0 20 20" />;`,
  ],
  "px-helper": [`const a = { fontSize: px(14) };`],
  "layout-constant": [
    `const CELL_SIZE = 40;`,
    `const ROW_HEIGHT = 52 as const;`,
    `function List({ itemHeight = 40 }) { return itemHeight; }`,
  ],
};

/** The same jobs, done through the theme. Must produce NOTHING. */
const CLEAN = `
import { rem, sxRem } from '../../../tokens/relative';
const DEFAULT_PAGE_SIZE = 50;
const VIRTUALIZATION_THRESHOLD = 100;
const a = (theme) => ({ backgroundColor: theme.palette.primary.main, color: theme.palette.primary.contrastText, padding: rem(theme, 12) });
const b = <Box sx={{ p: 2, gap: 1, mt: 0.5, borderRadius: 1, width: 1, height: 0.5, fontSize: sxRem(13) }} />;
const c = (theme) => ({ border: '1px solid transparent', boxShadow: \`0 0 0 \${rem(theme, 1)} \${theme.palette.primary.outline}\` });
const d = (theme) => ({ width: '100%', maxWidth: rem(theme, theme.breakpoints.values.sm), margin: '0 auto' });
const e = <svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" /></svg>;
const f = { color: 'inherit', background: 'transparent', lineHeight: 1.5, zIndex: 10 };
const hair = (divider) => <Box sx={{ borderBottom: divider ? 1 : 0 }} />;
const glow = { boxShadow: '0 0 0 0 rgba(var(--glow-color), 0.4)' };
const g = { margin: 0, top: 0, flex: 1, borderWidth: 1, border: '1px solid transparent', outline: '1px dashed transparent' };
const i = <Grid size={6}><CircularProgress thickness={4} /><Box width={1} height={0.5} /></Grid>;
const HOVER_OFFSET_MS = 300;
const DEBOUNCE_THRESHOLD = 250;
const rootSx = { p: 2, gap: 1 };
const h = (theme, n) => ({ rootMargin: \`\${remPx(theme, n)}px\`, border: \`\${FIELD_BORDER_WIDTH}px solid transparent\` });
`;

/** A metrics table holds the native renderer's dp — only its colours are in scope. */
const METRICS = `
export const SIZES = { sm: { height: 32, paddingHorizontal: 12, fontSize: 14 } };
export const PADDING = '6px 12px';
export const INK = '#fff';
`;

/**
 * TYPE-AWARE: most sizes reach a style through a NAME — a metrics table, a
 * size map — and a literal-only scan reports those files clean. Built as a
 * real program over two in-memory files so the checker resolves the import.
 */
function typedFindings(files, entry) {
  const host = ts.createCompilerHost({ noEmit: true });
  const read = host.readFile.bind(host);
  host.readFile = (f) => files[f] ?? read(f);
  host.fileExists = (f) => f in files || ts.sys.fileExists(f);
  host.directoryExists = (d) => Object.keys(files).some((f) => f.startsWith(`${d}/`)) || ts.sys.directoryExists(d);
  const getSf = host.getSourceFile.bind(host);
  host.getSourceFile = (f, lang) => (f in files ? ts.createSourceFile(f, files[f], lang, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS) : getSf(f, lang));
  const program = ts.createProgram([entry], { jsx: ts.JsxEmit.ReactJSX, noEmit: true, types: [], strict: true }, host);
  const found = scanSource(entry, files[entry], program.getTypeChecker(), program.getSourceFile(entry));
  if (process.env.UI_TOKENS_SELFTEST_DEBUG) console.log(found);
  return found.map((f) => f.rule);
}
const TYPED = {
  "/v/Sel.metrics.ts": [
    "export const SIZES = { sm: { height: 32, font: 14 } } as const; export const MAX_W: number = 400;",
    "export const BORDERS = { rest: 1, focused: 2 } as const; export const FIELD_BORDER_WIDTH = 1;",
    // A hairline's NAME on a value that is not 1: a length, whatever it is called.
    "export const FOCUS_BORDER_WIDTH = 2; export const LINES = { HAIRLINE: 1, THICK_HAIRLINE: 2 };",
  ].join("\n"),
  "/v/Sel.tsx": [
    "import { SIZES, MAX_W, BORDERS, FIELD_BORDER_WIDTH, FOCUS_BORDER_WIDTH, LINES } from './Sel.metrics';",
    "declare const rem: (t: unknown, n: number) => string; declare const theme: unknown;",
    "const a = { height: SIZES.sm.height, maxWidth: MAX_W };",
    "const b = { fontSize: SIZES.sm.font };",
    "const c = { height: rem(theme, SIZES.sm.height) };",
    // Traced to the vocabulary: clean.
    "declare const remPx: (t: unknown, n: number) => number; declare const i: number;",
    "const pitch = remPx(theme, 52); const geometry = { row: remPx(theme, 40) };",
    "const d = { height: pitch, top: i * pitch, width: Math.max(pitch, geometry.row), minHeight: -pitch };",
    "const e = { rootMargin: `${pitch}px`, border: `${FIELD_BORDER_WIDTH}px solid`, borderWidth: FIELD_BORDER_WIDTH };",
    "const rowHeight = remPx(theme, 52); const g = { rowHeight }; const g2 = { height: g.rowHeight, minHeight: Math.max(pitch, 0) };",
    "declare const c: boolean; const g3 = { top: c ? pitch : 0, width: c ? pitch : 'auto', rootMargin: `${c ? pitch : 0}px` };",
    "declare const w: number | undefined; const named = c ? pitch : undefined; const g4 = { height: named, minHeight: named ?? pitch };",
    "const auto = c ? pitch : 'auto'; const g5 = { width: auto };",
    // A named hairline that holds 1 — a literal type, or a member initialised to 1: clean.
    "const e2 = { borderWidth: LINES.HAIRLINE, outline: `${LINES.HAIRLINE}px solid` };",
    // Raw riding along: flagged.
    "const f = { height: remPx(theme, 52) + 40, borderWidth: BORDERS.focused };",
    // A hairline's name on 2px: flagged on the key, and glued onto `px`.
    "const f2 = { borderWidth: FOCUS_BORDER_WIDTH, borderTopWidth: LINES.THICK_HAIRLINE, border: `${FOCUS_BORDER_WIDTH}px solid` };",
    // Untyped: cannot be proven relative, so it is reported.
    "declare const untyped: any; const h = { width: untyped };",
    "let grow = remPx(theme, 8); grow += 40; const k = { height: grow };",
    "let o = { h: remPx(theme, 52) }; o = { h: 40 }; const k2 = { height: o.h };",
    "const m = { hm: remPx(theme, 52) }; m.hm += 40; const k3 = { height: m.hm };",
    "const styles: Record<string, unknown> = {}; styles.height = 40; styles['fontSize'] = 13;",
  ].join("\n"),
};

const failures = [];
const rulesOf = (path, src) => scanSource(path, src).map((f) => f.rule);

const cases = RULES.flatMap((rule) => (VIOLATIONS[rule] ?? []).map((src) => ({ rule, src })));
for (const { rule, src } of cases) {
  if (!rulesOf(AS, src).includes(rule)) failures.push(`${rule} did NOT fire on: ${src}`);
}
for (const rule of RULES.filter((r) => !(r in VIOLATIONS) && !COLOUR_RULES.includes(r))) failures.push(`${rule} has no violating fixture`);

const typed = typedFindings(TYPED, "/v/Sel.tsx");
if (typed.filter((r) => r === "raw-number-length").length !== 11) {
  failures.push(`type-aware: expected 11 raw-number-length (height and maxWidth through a name, remPx()+40, a typed 2px border, a 2px FOCUS_BORDER_WIDTH, a 2px LINES.THICK_HAIRLINE, an untyped width, a reassigned let, a reassigned object, a mutated member, an assigned styles.height), got ${JSON.stringify(typed)}`);
}
// Exactly one: `${FOCUS_BORDER_WIDTH}px` (2px under a hairline's name). A px glued
// onto a remPx-traced value, or onto a named hairline that holds 1, is clean.
if (typed.filter((r) => r === "raw-length").length !== 1) {
  failures.push(`type-aware: expected 1 raw-length (a 2px FOCUS_BORDER_WIDTH glued onto px), got ${JSON.stringify(typed)}`);
}
if (typed.filter((r) => r === "raw-font-size").length !== 2) failures.push(`type-aware: expected 2 raw-font-size (fontSize through a name, an assigned styles fontSize), got ${JSON.stringify(typed)}`);

const cleanHits = scanSource(AS, CLEAN);
if (cleanHits.length > 0) {
  failures.push(`clean fixture flagged ${cleanHits.length}:\n${cleanHits.map((h) => `      ${h.rule} line ${h.line}: ${h.snippet}`).join("\n")}`);
}

const metricsRules = rulesOf(AS_METRICS, METRICS);
if (!metricsRules.includes("raw-color")) failures.push("metrics: a colour in a *.metrics.ts file was not flagged");
if (metricsRules.some((r) => r !== "raw-color" && !COLOUR_RULES.includes(r))) failures.push(`metrics: lengths were flagged in a *.metrics.ts file (${metricsRules.join(", ")})`);

// The scope is the part a moved folder would silently break.
const scope = scopeFiles();
const mustScan = "packages/ui/src/components/form/Button/Button.styles.ts";
if (!scope.includes(mustScan)) failures.push(`scope lost ${mustScan} — the gate is looking somewhere else`);
if (scope.length < 200) failures.push(`scope holds only ${scope.length} files — expected the whole component tree`);
for (const f of scope) {
  if (/(\.test\.|__tests__|\/src\/tokens\/)/.test(f)) failures.push(`scope includes a file it must not read: ${f}`);
}
// Every renderer and package the colour rules cover, stories included.
for (const part of [/\.native\.tsx$/, /\.stories\.tsx$/, /^packages\/app-shell\//, /^packages\/report-builder\//, /panel-tokens\.ts$/]) {
  if (!scope.some((f) => part.test(f))) failures.push(`scope holds no file like ${part}`);
}

const tree = findingsOfNewTree();
failures.push(...colourFailures(), ...treeFailures(tree), ...doorFailures(), ...splitFailures());

// ---- the ratchet: what the gate DECIDES from counts ---------------------------
const RATCHET_KEY = "a/b.ts — role-ink";
/** The failures for one bucket: the tree's count, the ledger's, main's. */
function decide({ tree: now, listed, main, scannerMoved = false, kind = "grandfathered" }) {
  const entries = (n) => (n === null ? [] : [[findingOf(RATCHET_KEY, n), { kind, why: "a reason long enough to count as a written argument" }]]);
  return verdict({
    counts: new Map(now === 0 ? [] : [[RATCHET_KEY, now]]), detail: new Map(), ledger: new Map(entries(listed)),
    baseline: main === null ? { unreachable: true } : { counts: new Map([[RATCHET_KEY, main]]) }, scannerMoved,
  }).failures.length;
}
const RATCHET = [
  { what: "today's count passes", given: { tree: 2, listed: 2, main: 2 }, fails: 0 },
  { what: "a gain fails", given: { tree: 3, listed: 2, main: 2 }, fails: 3 },
  { what: "a gain written in the ledger still fails", given: { tree: 3, listed: 3, main: 2 }, fails: 1 },
  { what: "a loss passes", given: { tree: 1, listed: 1, main: 2 }, fails: 0 },
  { what: "the last loss passes", given: { tree: 0, listed: null, main: 2 }, fails: 0 },
  { what: "a loss left listed fails as stale", given: { tree: 0, listed: 2, main: 2 }, fails: 1 },
  { what: "a changed scanner may raise a count", given: { tree: 3, listed: 3, main: 2, scannerMoved: true }, fails: 0 },
  { what: "an argued exemption is not held to main", given: { tree: 3, listed: 3, main: 2, kind: "exempt" }, fails: 0 },
  { what: "an unreadable main fails", given: { tree: 2, listed: 2, main: null }, fails: 1 },
];
for (const { what, given, fails } of RATCHET) {
  const got = decide(given);
  if (got !== fails) failures.push(`ratchet: ${what}: expected ${fails} failure(s), got ${got}`);
}

// Splitting a file moves its findings; it adds none.
const splitCase = ({ now, main, edited = [], argued = [], exempt = [] }) => verdict({
  counts: new Map(Object.entries(now)), detail: new Map(), scannerMoved: false,
  baseline: { counts: new Map(Object.entries(main)), exempt: new Set(argued), edited: new Set(edited) },
  ledger: new Map(Object.entries(now).map(([k, n]) => [findingOf(k, n), { kind: exempt.includes(k) ? "exempt" : "grandfathered", why: "a reason long enough to count as a written argument" }])),
}).failures.length;
const [OLD, SPLIT] = ["a/b.ts — role-ink", "a/b.part.ts — role-ink"];
const SPLITS = [
  { what: "a split file keeps its folder's findings", now: { [OLD]: 1, [SPLIT]: 2 }, main: { [OLD]: 3 }, fails: 0 },
  { what: "a split that adds one fails", now: { [OLD]: 2, [SPLIT]: 2 }, main: { [OLD]: 3 }, fails: 1 },
  { what: "another rule's loss pays for nothing", now: { [SPLIT]: 1 }, main: { "a/b.ts — colour-mix": 1 }, fails: 1 },
  { what: "another folder's loss pays for nothing", now: { "c/b.ts — role-ink": 1 }, main: { [OLD]: 1 }, fails: 1 },
  { what: "a file main names does not gain what its folder lost", now: { [OLD]: 1, [SPLIT]: 2 }, main: { [OLD]: 2, [SPLIT]: 1 }, fails: 1 },
  { what: "a file of main's edited here does not gain what a sibling lost", now: { [SPLIT]: 2 }, main: { [OLD]: 2 }, edited: ["a/b.part.ts"], fails: 1 },
  { what: "what main exempts pays for nothing", now: { [SPLIT]: 2 }, main: { [OLD]: 2 }, argued: [OLD], fails: 1 },
  { what: "what this branch exempts pays for nothing either", now: { [OLD]: 2, [SPLIT]: 2 }, main: { [OLD]: 2 }, exempt: [OLD], fails: 1 },
  { what: "an exemption here is not counted against the split", now: { "a/c.ts — role-ink": 5, [SPLIT]: 2 }, main: { [OLD]: 2 }, exempt: ["a/c.ts — role-ink"], fails: 0 },
  { what: "a file main names by another rule does not gain either", now: { [SPLIT]: 1 }, main: { [OLD]: 1, "a/b.part.ts — colour-mix": 1 }, fails: 1 },
];
for (const { what, fails, ...given } of SPLITS) {
  const got = splitCase(given);
  if (got !== fails) failures.push(`ratchet: ${what}: expected ${fails} failure(s), got ${got}`);
}

// The door above opens for the MEASURE alone.
const SCANNER = Object.fromEntries(SCANNER_FILES.map((path) => [path, "// why\nexport const A = 1;\n"]));
const reader = (files) => (path) => files[path] ?? null;
const [first] = SCANNER_FILES;
const DOOR = [
  { what: "the same scanner", here: SCANNER, opens: false },
  { what: "a comment", here: { ...SCANNER, [first]: "// another reason\nexport const A = 1;\n" }, opens: false },
  { what: "a changed rule", here: { ...SCANNER, [first]: "// why\nexport const A = 2;\n" }, opens: true },
  { what: "a removed scanner file", here: { ...SCANNER, [first]: undefined }, opens: true },
  { what: "a new scanner file", main: { ...SCANNER, [first]: undefined }, here: SCANNER, opens: true },
  { what: "a main that cannot be read", main: {}, here: SCANNER, opens: false },
];
for (const { what, main = SCANNER, here, opens } of DOOR) {
  if (scannerChanged(reader(main), reader(here)) !== opens) failures.push(`scannerChanged: ${what} should ${opens ? "" : "not "}let a count rise`);
}
for (const path of SCANNER_FILES) if (!existsSync(path)) failures.push(`SCANNER_FILES names a file that is not there: ${path}`);
for (const name of ["messages", "data-grounds"]) {
  if (SCANNER_FILES.includes(`scripts/lib/ui-tokens-${name}.mjs`)) failures.push(`ui-tokens-${name}.mjs is not the measure, and must not let a count rise`);
}
// What the measure imports is the measure, unless it is one of the two above.
const NOT_MEASURE = /ui-tokens-data-grounds\.mjs$/;
const importsOf = (path) => [...readFileSync(path, "utf8").matchAll(/from "\.\/(ui-tokens-[\w-]+\.mjs)"/g)].map(([, name]) => ({ path, name }));
failures.push(...SCANNER_FILES.flatMap(importsOf).filter(({ name }) => !NOT_MEASURE.test(name) && !SCANNER_FILES.includes(`scripts/lib/${name}`))
  .map(({ path, name }) => `${path} reads ${name}, which SCANNER_FILES does not name`));
if (Object.keys(COLOUR_MESSAGES).join() !== COLOUR_RULES.join()) failures.push("a colour rule has no message, or a message no rule");

// Every line of a refused bucket is printed, the last one included.
const many = Array.from({ length: 9 }, (_, i) => `a/b.ts:${i + 1} line ${i + 1}`);
const [refusal = ""] = verdict({
  counts: new Map([[RATCHET_KEY, 9]]), detail: new Map([[RATCHET_KEY, many]]), ledger: new Map(), baseline: { counts: new Map([[RATCHET_KEY, 9]]) }, scannerMoved: false,
}).failures;
if (!many.every((line) => refusal.includes(line))) failures.push("a refusal hides some of its lines");

// A new file, in no list anywhere: refused twice (unlisted, and above main's
// zero), and told what to read instead.
const fresh = verdict({ ...tree, ledger: new Map(), baseline: { counts: new Map() }, scannerMoved: false }).failures;
for (const key of tree.counts.keys()) {
  const mine = fresh.filter((f) => f.startsWith(key));
  if (mine.length !== 2) failures.push(`a new file was not refused: ${key} (${mine.length} failure(s))`);
  if (!mine.some((f) => f.includes(COLOUR_MESSAGES[key.split(" — ")[1]]))) failures.push(`${key}: the refusal does not say what to read instead`);
}

const round = parseFinding(findingOf("a/b.ts — raw-color", 3));
if (!round || round.key !== "a/b.ts — raw-color" || round.count !== 3) failures.push("findingOf/parseFinding do not round-trip");

if (failures.length > 0) {
  console.error(`[ui-tokens selftest] ${failures.length} failure(s):\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
console.log(`[ui-tokens selftest] ok — ${RULES.length} rules each fire on their fixtures, the clean files stay clean, a new file and a gain fail, a loss passes, ${scope.length} files in scope.`);
