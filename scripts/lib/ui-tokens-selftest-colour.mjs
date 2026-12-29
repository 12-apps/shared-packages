// The fixtures of the COLOUR rules (FUT-8228), for `../ui-tokens-selftest.mjs`.
// Each rule has sources it must refuse and sources that do the same job through
// the theme, which no colour rule may flag; both on a web and a `.native.` file.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { collectFindings } from "./ui-tokens-collect.mjs";
import { COLOUR_RULES } from "./ui-tokens-colour-words.mjs";
import { DATA_GROUNDS } from "./ui-tokens-data-grounds.mjs";
import { scanSource } from "./ui-tokens-scan.mjs";

const FOLDER = "packages/ui/src/components/form/Selftest";
const PATHS = {
  web: `${FOLDER}/Selftest.styles.tsx`,
  native: `${FOLDER}/Selftest.look.native.tsx`,
  story: `${FOLDER}/Selftest.stories.tsx`,
};
const DATA_GROUND = Object.keys(DATA_GROUNDS)[0];

const CASES = {
  "contrast-math": {
    red: {
      web: [
        `const a = getContrastRatio(ink, ground);`,
        `import { contrastRatio as measure } from '../x'; const b = measure(ink, ground);`,
        `const c = theme.palette.getLuminance(fill);`,
        `const MIN_TEXT_CONTRAST = 4.5;`,
        `const d = { minContrast: 3 };`,
        `const e = (contrast) => contrast >= 4.5;`,
        `const f = (ratio) => 3 > ratio;`,
        `const brightness = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;`,
      ],
      native: [`const a = getContrastRatio(ink, ground);`, `const LABEL_MIN_CONTRAST = 4.5;`],
    },
    green: {
      web: [
        `const a = (aspectRatio) => aspectRatio > 1.5; const b = { ratio: 2 };`,
        `const floor = theme.contrast.text;`,
        `const c = (count) => count > 3; const d = (contrast) => contrast * 100; const e = { contrast: measured };`,
      ],
      native: [`const a = { aspectRatio: 1 };`],
    },
  },
  "contrast-call": {
    red: {
      web: [
        `const a = inkFor(theme, ground);`,
        `const b = holdContrast(ink, [ground]);`,
        `const c = readableInk(theme, fill); const d = inkOnWash(theme, role); const e = brandPaint(theme, role);`,
        `import { inkFor as ink } from '../../../tokens'; const f = ink(theme, ground);`,
        `const g = theme.palette.getContrastText(fill);`,
      ],
      native: [`const a = inkFor(theme, ground);`, `const b = brandPaint(theme, role);`],
    },
    green: {
      web: [
        `const a = theme.palette.primary.ink; const b = palette.info.washInk;`,
        // A function of this file that happens to share the name.
        `function inkOn(a) { return a.length; } const c = inkOn(list);`,
      ],
      native: [`const a = theme.palette.primary.mark;`],
      [DATA_GROUND]: [`const a = inkFor(theme, photo);`],
    },
    // The closed list allows one function, not the calculation.
    alsoRed: { [DATA_GROUND]: [`const a = holdContrast(ink, [photo]);`] },
  },
  "colour-mix": {
    red: {
      web: [
        `const a = { borderColor: alpha(theme.palette.primary.main, 0.2) };`,
        `const b = darken(main, 0.1); const c = lighten(main, 0.1); const d = theme.lighten(main, 0.1);`,
        `const e = blend(a, b);`,
        `const i = theme.mix(a, b);`,
        `import * as T from '../../../tokens'; const j = T.mix(a, b);`,
        `const f = { borderColor: 'color-mix(in srgb, currentColor 20%, transparent)' };`,
        "const g = (c) => ({ border: `1px solid color-mix(in srgb, ${c} 20%, transparent)` });",
        "const h = (w, c) => ({ border: `${w} solid color-mix(in srgb, ${c} 20%, transparent)` });",
      ],
      native: [`const a = { borderColor: alpha(theme.palette.primary.main, 0.2) };`, `const b = darken(main, 0.1);`],
    },
    green: {
      web: [`const a = { borderColor: theme.palette.primary.outline }; const alphaOf = 1; const m = audio.mix(a);`],
      native: [`const a = { borderColor: theme.palette.primary.outline };`],
    },
  },
  "fixed-ink": {
    red: {
      web: [
        `const a = { color: '#123456' };`,
        `const b = { color: 'white' }; const c = <Box sx={{ color: 'common.white' }} />;`,
        `const d = { color: absoluteInk(theme).black };`,
        `const e = (on) => ({ color: on ? theme.palette.text.primary : theme.palette.common.white });`,
        `const f = { labelInk: 'rgba(0, 0, 0, 0.6)' };`,
        `const g = <Icon color="#fff" />;`,
        `const ink = theme.palette.grey[700];`,
        `const h = { color: on && '#fff' };`,
        `const i = (t) => ({ color: () => { if (t) { return '#fff'; } return 'inherit'; } });`,
        `let tint = 'inherit'; if (on) tint = '#fff'; const j = { color: tint };`,
        `element.style.color = '#fff';`,
      ],
      native: [`const a = { color: '#fff' };`, `import { WHITE } from '../x'; const b = <Icon color={WHITE} />;`],
    },
    green: {
      web: [
        `const a = { color: theme.palette.text.primary }; const b = { color: 'text.secondary' }; const c = { color: 'inherit' };`,
        `const d = <Icon color="primary" />;`,
        // A name declared twice is not followed.
        `const e = (tint) => ({ color: tint }); const f = () => { const tint = '#fff'; return tint; };`,
        `const g = (tint) => ({ color: tint }); const h = () => { let tint; tint = '#fff'; return tint; };`,
      ],
      // A shadow is not an ink.
      native: [`const a = { color: theme.palette.text.primary }; const s = { offsetY: 2, blurRadius: 4, color: '#000' };`],
    },
  },
  "role-ink": {
    red: {
      web: [
        `const a = { color: theme.palette.primary.main };`,
        `const b = <Box sx={{ color: 'primary.dark' }} />;`,
        `const c = { iconColor: accent.light };`,
        `const { main } = theme.palette.primary; const d = { color: main };`,
        `const { main: fill } = accent; const h = { color: fill };`,
        `const e = { color: theme.palette.warning.dark };`,
        `const g = <Box sx={{ color: (t) => t.palette.primary.main }} />;`,
        `const f = { color: theme.palette.primary.contrastText };`,
        // A status role's main is a fill too: warning is 3.11 on white in the default theme.
        `const i = { color: theme.palette.error.main };`,
        `const j = <Box sx={{ color: 'success.main' }} />;`,
        `const k = { color: 'warning.main' }; const l = { color: 'info.main' };`,
        // The role is chosen, the shade is written.
        "const m = { color: `${color}.main` };",
        "const n = { color: `${color}.contrastText` };",
        `const o = { color: color + '.main' };`,
        `const p = { color: theme.palette[color]['main'] };`,
        // MUI resolves the bare role to its main.
        `import Typography from '@mui/material/Typography/index.js'; const q = <Typography color="primary" />;`,
        `import { Typography as T } from '../../../mui'; const r = <T color={on ? 'error' : 'text.secondary'} />;`,
        `import CheckIcon from '@mui/icons-material/Check'; const s = <CheckIcon color="success" />;`,
        // A table of the same file.
        `const INK = { brand: theme.palette.primary.main, plain: 'inherit' }; const t = { color: INK[tone] };`,
        `const INK = { brand: theme.palette.primary.main, plain: 'inherit' }; const u = { color: INK.brand };`,
        `const LOOK = { brand: { text: theme.palette.primary.main } }; const v = { color: LOOK[tone].text };`,
        `const LOOK = { brand: { text: theme.palette.primary.main } }; const { text } = LOOK.brand; const w = { color: text };`,
        `const { main: color } = accent; const x = { color };`,
      ],
      native: [
        `const a = { color: theme.palette.primary.main };`,
        `const b = <Icon color={accent.main} />;`,
        `const c = { color: theme.palette.danger.main };`,
        `const d = <Icon color="danger.main" />;`,
        "const e = <Icon color={`${tone}.main`} />;",
        `const INK = { brand: accent.main, plain: theme.palette.text.primary }; const f = { color: INK[tone] };`,
      ],
    },
    green: {
      web: [
        `const a = { color: theme.palette.primary.ink }; const b = <Icon color={accent.mark} />;`,
        `const c = { color: theme.palette.error.ink }; const d = <Box sx={{ color: 'success.ink' }} />;`,
        // The token of a table that also holds a fill, and a component that solves its own color prop.
        `const INK = { brand: theme.palette.primary.main, plain: theme.palette.text.primary }; const h = { color: INK.plain };`,
        `import Typography from '@mui/material/Typography/index.js'; import { Text } from '../../typography/Text'; const i = <Typography color="text.secondary" />; const j = <Text color="primary" />;`,
        `import { Link } from '../../navigation/Link'; const s = <Link color="primary" />;`,
        // The fill is around the ink: a state, a spread, the element that holds it.
        `const k = { bgcolor: 'primary.main', '&:hover': { color: 'primary.contrastText' } };`,
        `const FILL = { bgcolor: 'primary.main' }; const l = { ...FILL, color: 'primary.contrastText' };`,
        `const m = { bgcolor: 'primary.main', ...(on ? { color: 'primary.contrastText' } : {}) };`,
        `const n = <Box sx={{ bgcolor: 'primary.main' }}><Box><Icon sx={{ color: 'primary.contrastText' }} /></Box></Box>;`,
        `const o = <Box bgcolor="primary.main" color="primary.contrastText" />;`,
        "const q = { bgcolor: `${color}.main`, color: `${color}.contrastText` };",
        `const p = theme.palette.primary; const r = { backgroundColor: theme.palette.primary.main, color: p.contrastText };`,
        `const e = { borderColor: theme.palette.primary.main };`,
        `const f = { backgroundColor: theme.palette.primary.main, color: theme.palette.primary.contrastText };`,
        `const g = { bgcolor: 'primary.dark', color: 'primary.contrastText' };`,
      ],
      native: [`const a = { container: { backgroundColor: accent.main }, label: { color: accent.contrastText } };`],
    },
  },
  "brand-ink-ground": {
    red: {
      web: [
        `const a = { backgroundColor: alpha(theme.palette.primary.main, 0.7), color: theme.palette.primary.contrastText };`,
        `const b = { bgcolor: 'background.paper', color: 'primary.contrastText' };`,
        `const c = { backgroundColor: theme.palette.secondary.main, color: theme.palette.primary.contrastText };`,
        "const d = { background: `linear-gradient(90deg, ${p.main}, ${p.dark})`, color: p.contrastText };",
        `const e = { background: sheen(theme), color: theme.palette.primary.onFill };`,
        `const f = { backgroundColor: p.main, color: p.contrastText, '&:hover': { backgroundColor: theme.palette.action.hover } };`,
        `const g = { backgroundColor: theme.palette.background.paper, color: inkOver([accent.main]) };`,
        // The branches crossed: the brand's ink on the branch that paints no brand.
        `const h = { bgcolor: on ? 'primary.main' : 'action.selected', color: on ? 'text.secondary' : 'primary.contrastText' };`,
        `const i = { bgcolor: on ? 'primary.main' : 'action.selected', color: !on ? 'primary.contrastText' : 'text.secondary' };`,
        `const j = { bgcolor: tone !== 'brand' ? 'primary.main' : 'action.selected', color: tone === 'brand' ? 'primary.contrastText' : 'inherit' };`,
        `const h2 = { bgcolor: on ? 'primary.main' : 'action.selected', color: 'primary.contrastText' };`,
        `const k = { bgcolor: on ? 'primary.main' : 'action.selected', color: other ? 'primary.contrastText' : 'inherit' };`,
        `const FILL = { brand: 'action.selected', plain: 'primary.main' }; const INK = { brand: 'primary.contrastText', plain: 'inherit' }; const l = { bgcolor: FILL[tone], color: INK[tone] };`,
        `const PAPER = { bgcolor: 'background.paper' }; const m = { bgcolor: 'primary.main', ...PAPER, color: 'primary.contrastText' };`,
        `const n = <Box sx={{ bgcolor: 'primary.main' }}><Box sx={{ bgcolor: 'background.paper' }}><Icon sx={{ color: 'primary.contrastText' }} /></Box></Box>;`,
        "const o = { bgcolor: `${other}.main`, color: `${color}.contrastText` };",
        "const q = { bgcolor: 'primary.main', backgroundImage: `linear-gradient(90deg, ${a}, ${b})`, color: 'primary.contrastText' };",
        "const r = { backgroundImage: `linear-gradient(90deg, ${a}, ${b})`, bgcolor: 'primary.main', color: 'primary.contrastText' };",
        `const s = { bgcolor: 'background.paper', ...(on ? { bgcolor: 'primary.main' } : {}), color: 'primary.contrastText' };`,
      ],
      native: [
        `const a = { container: { backgroundColor: alpha(accent.main, 0.1) }, label: { color: accent.contrastText } };`,
        `const b = { backgroundColor: theme.palette.background.paper, color: accent.contrastText };`,
        `const c = { container: { backgroundColor: on ? accent.main : theme.palette.background.paper }, label: { color: on ? accent.ink : accent.contrastText } };`,
      ],
    },
    green: {
      web: [
        `const a = { backgroundColor: p.main, color: p.contrastText, '&:hover': { backgroundColor: p.hover } };`,
        `const b = { backgroundColor: p.main, color: p.contrastText, '&:hover': { backgroundColor: theme.palette.action.hover, color: p.ink } };`,
        `const c = { backgroundColor: p.wash, color: p.washInk };`,
        // Ink and ground chosen by one condition: each branch is its own pair.
        `const d = { bgcolor: on ? 'primary.main' : 'action.selected', color: on ? 'primary.contrastText' : 'text.secondary' };`,
        `const e = { bgcolor: !on ? 'action.selected' : 'primary.main', color: on ? 'primary.contrastText' : 'text.secondary' };`,
        `const f = { bgcolor: tone === 'brand' ? 'primary.main' : 'action.selected', color: tone !== "brand" ? 'text.secondary' : 'primary.contrastText' };`,
        `const g = { bgcolor: on && ready ? 'primary.main' : 'action.selected', color: on && ready ? 'primary.contrastText' : 'inherit' };`,
        `const h = { bgcolor: on || ready ? 'action.selected' : 'primary.main', color: !(on || ready) ? 'primary.contrastText' : 'inherit' };`,
        `const FILL = { brand: 'primary.main', plain: 'action.selected' }; const INK = { brand: 'primary.contrastText', plain: 'inherit' }; const i = { bgcolor: FILL[tone], color: INK[tone] };`,
        `const j = { bgcolor: 'background.paper', ...(on ? { bgcolor: 'primary.main', color: 'primary.contrastText' } : { color: 'inherit' }) };`,
        `const k = <Box sx={{ bgcolor: on ? 'primary.main' : 'background.paper' }}>{on ? <Icon sx={{ color: 'primary.contrastText' }} /> : null}</Box>;`,
        `const l = <Box sx={{ bgcolor: on ? 'background.paper' : 'primary.main' }}>{on ? null : <Icon sx={{ color: 'primary.contrastText' }} />}</Box>;`,
        `const m = <Box sx={{ bgcolor: on ? 'primary.main' : 'background.paper' }}>{on && <Icon sx={{ color: 'primary.contrastText' }} />}</Box>;`,
        `const n = { bgcolor: 'primary.main', ...(!on && { bgcolor: 'action.selected' }), color: on ? 'primary.contrastText' : 'inherit' };`,
        `const p = { ...(look === 'solid' && { bgcolor: 'primary.main', color: 'primary.contrastText' }), ...(look === 'quiet' && { '&:hover': { bgcolor: 'action.hover' } }) };`,
        `const FILL = { brand: 'primary.main', plain: 'action.selected' }; const o = { bgcolor: FILL[tone], color: tone === 'brand' ? 'primary.contrastText' : 'inherit' };`,
      ],
      native: [
        `const a = { backgroundColor: accent.main, color: accent.contrastText };`,
        `const b = { backgroundColor: on ? accent.main : theme.palette.background.paper, color: on ? accent.contrastText : theme.palette.text.primary };`,
        `const c = { container: { backgroundColor: on ? accent.main : theme.palette.action.selected }, label: { color: on ? accent.contrastText : accent.ink } };`,
        `const d = { solid: { backgroundColor: accent.main, color: accent.contrastText }, plain: { backgroundColor: theme.palette.background.paper } };`,
      ],
    },
  },
  "ground-not-token": {
    red: {
      web: [
        `const a = { background: '#fafafa' }; `,
        `const b = { bgcolor: 'grey.100' };`,
        `const c = (on) => ({ backgroundColor: on ? alpha(theme.palette.primary.main, 0.1) : undefined });`,
        "const d = { backgroundImage: `linear-gradient(90deg, ${a}, ${b})` };",
        "const e = { background: `${theme.palette.primary.main}22` };",
        `const tint = darken(paper, 0.1); const f = { backgroundColor: tint };`,
        `const FILL = { soft: alpha(main, 0.1), plain: 'transparent' }; const g = { backgroundColor: FILL[tone] };`,
        `const h = <Box bgcolor="grey.100" />;`,
      ],
      native: [`const a = { backgroundColor: '#fff' };`, `const b = { backgroundColor: alpha(accent.main, 0.1) };`],
    },
    green: {
      web: [
        `const a = { background: 'transparent' }; const b = { bgcolor: 'background.paper' }; const c = { bgcolor: 'action.hover' };`,
        `const d = { backgroundColor: theme.palette.primary.wash };`,
      ],
      native: [`const a = { backgroundColor: theme.palette.background.paper }; const b = { backgroundColor: accent.main };`],
    },
  },
  "text-opacity": {
    red: {
      web: [
        `const a = { fontSize: 'inherit', opacity: 0.7 };`,
        `const b = <Text sx={{ opacity: 0.6 }}>{words}</Text>;`,
        `const c = <Box sx={{ opacity: 0.6 }}>Words</Box>;`,
        `const g = <Box sx={{ opacity: 0.6 }}><Text>{words}</Text></Box>;`,
        `const d = styled('span')({ opacity: 0.6 });`,
        `const IDLE_OPACITY = 0.6; const e = <Text sx={{ opacity: IDLE_OPACITY }} />;`,
        `const f = (disabled, busy) => ({ color: 'inherit', opacity: disabled ? 0.4 : busy ? 0.7 : 1 });`,
        `const h = (disabled) => (disabled ? {} : { color: 'inherit', opacity: 0.7 });`,
        `const WORDS = { fontSize: 'inherit' }; const i = { ...WORDS, opacity: 0.7 };`,
      ],
      native: [`const a = <Text style={{ opacity: 0.6 }}>{words}</Text>;`, `const b = { lineHeight: 20, opacity: M.idle };`],
    },
    green: {
      web: [
        `const a = <Box sx={{ opacity: 0.5 }} />; const b = { color: 'inherit', opacity: 1 }; const c = { color: 'inherit', opacity: 0 };`,
        `const d = (disabled) => ({ color: 'inherit', opacity: disabled ? 0.4 : 1 });`,
        `const e = { '&:disabled': { color: 'inherit', opacity: 0.4 } }; const f = (disabled) => disabled && { color: 'inherit', opacity: 0.4 };`,
        `const g = (disabled) => (disabled ? { color: 'inherit', opacity: 0.4 } : {});`,
        `const h = (disabled) => ({ color: 'inherit', opacity: !disabled ? 1 : 0.4 }); const i = { color: 'inherit', opacity: M.disabledOpacity };`,
      ],
      native: [`const a = (disabled) => <Text style={{ opacity: disabled ? 0.4 : 1 }}>{words}</Text>; const b = <View style={{ opacity: 0.4 }} />;`],
    },
  },
  "passed-colour": {
    red: {
      web: [
        `import { Card } from '../../layout/Card'; const a = <Card sx={{ bgcolor: 'action.hover' }} />;`,
        `import { Card } from '../../layout/Card'; const LOOK = { borderColor: 'divider' }; const b = <Card sx={LOOK} />;`,
        `import { Text } from '@12-apps/ui'; const c = <Text className="text-red-500">x</Text>;`,
        `import { Card } from '../../layout/Card'; const LOOK = { borderColor: 'divider' }; const d = <Card sx={{ ...LOOK, mt: 1 }} />;`,
        `import { Card } from '../../layout/Card'; const LOOK = { borderColor: 'divider' }; const e = <Card sx={[LOOK, { mt: 1 }]} />;`,
        `import { Card } from '../../layout/Card'; const LOOK = { borderColor: 'divider' }; const f = <Card sx={{ '&:hover': LOOK }} />;`,
        `import { Card } from '../../layout/Card'; const g = <Card sx={() => { return { borderColor: 'divider' }; }} />;`,
        `import { Card } from '../../layout/Card'; const props = { sx: { borderColor: 'divider' } }; const h = <Card {...props} />;`,
      ],
      native: [
        `import { Card } from '../../layout/Card'; const a = <Card style={{ backgroundColor: theme.palette.primary.wash }} />;`,
        `import { Card } from '../../layout/Card'; const LOOK = { borderColor: line }; const b = <Card style={{ ...LOOK, marginTop: 1 }} />;`,
      ],
      story: [
        `import { Selftest } from './Selftest'; const a = <Selftest style={{ color: 'white' }} />;`,
        `import { Selftest } from './Selftest'; const meta = { component: Selftest }; export const A = { args: { sx: { color: 'text.primary', bgcolor: 'action.hover' } } };`,
        `import { Selftest } from './Selftest'; const meta = { component: Selftest }; export const B = {}; B.args = { className: 'bg-white' };`,
        `const LOOK = { color: 'white' }; const base = { sx: { ...LOOK, mt: 1 } }; export const C = { args: { ...base, label: 'x' } };`,
      ],
    },
    green: {
      web: [
        `import { Card } from '../../layout/Card'; const a = <Card variant="outlined" sx={{ mt: 2, boxShadow: 0 }} className="wide" />;`,
        `import { Card } from '../../layout/Card'; const d = <Card slots={{ color: 'primary' }} />;`,
        `import { Box } from '../../../mui'; import { Stack } from '@12-apps/ui/mui'; const e = <Box sx={{ color: 'divider' }}><Stack sx={{ color: 'divider' }} /></Box>;`,
        // A component's own parts, and a plain element, are its own drawing.
        `import { Part } from './Selftest.parts'; const b = <Part sx={{ bgcolor: 'action.hover' }} />; const c = <Box sx={{ borderColor: 'divider' }} />;`,
      ],
      native: [`import { Card } from '../../layout/Card'; const a = <Card style={{ marginTop: 2 }} />; const b = <View style={{ borderColor: line }} />;`],
      story: [
        `import { Selftest } from './Selftest'; const a = <Selftest color="primary" />; const b = <div style={{ color: 'white' }} />;`,
        `import { Selftest } from './Selftest'; const meta = { component: Selftest }; export const A = { args: { color: 'primary', sx: { mt: 1 }, series: { color: 'data' } } };`,
        `import { Box } from '../../../mui'; const meta = { component: Box }; export const A = { args: { sx: { color: 'divider' } } };`,
      ],
    },
  },
};

/** Sources whose WHOLE answer is stated: one mistake is one finding, and a size is read only where the web draws it. */
const EXACT = [
  { path: PATHS.web, source: `const a = getContrastRatio(ink, ground) >= 4.5;`, rules: ["contrast-math"] },
  { path: PATHS.web, source: `const a = { color: inkOver([accent.main]) };`, rules: ["contrast-call"] },
  { path: PATHS.web, source: `const a = { bgcolor: 'background.paper', color: inkOver([a.main, b.main]) };`, rules: ["contrast-call"] },
  { path: PATHS.web, source: `const a = { padding: '6px' };`, rules: ["raw-length"] },
  { path: PATHS.native, source: `const a = { padding: '6px 12px' };`, rules: [] },
  { path: PATHS.story, source: `const a = { padding: '6px 12px', color: '#fff' };`, rules: [] },
  { path: `${FOLDER}/Selftest.stories.data.ts`, source: `const a = { padding: '6px 12px', color: '#fff' };`, rules: [] },
  { path: "packages/app-shell/src/react/new.ts", source: `const a = { padding: '6px 12px' };`, rules: [] },
];
function exactFailures({ path, source, rules }) {
  const got = scanSource(path, source).map((f) => f.rule);
  return got.join() === rules.join() ? [] : [`expected [${rules}], got [${got}] in ${path}: ${source}`];
}

const colourRulesOf = (path, source) => scanSource(path, source).map((f) => f.rule).filter((rule) => COLOUR_RULES.includes(rule));
const each = (group = {}) => Object.entries(group).flatMap(([where, sources]) => sources.map((source) => ({ where, path: PATHS[where] ?? where, source })));

function fixtureFailures(rule, { red, alsoRed, green }) {
  const missed = [...each(red), ...each(alsoRed)].filter((c) => !colourRulesOf(c.path, c.source).includes(rule))
    .map((c) => `${rule} did NOT fire (${c.where}) on: ${c.source}`);
  const cried = each(green).map((c) => ({ ...c, hits: colourRulesOf(c.path, c.source) })).filter((c) => c.hits.length > 0)
    .map((c) => `${rule}: a green case (${c.where}) was flagged ${c.hits.join(", ")}: ${c.source}`);
  const sides = [red, green].flatMap((g) => ["web", "native"].filter((where) => !g[where]?.length));
  return [...missed, ...cried, ...sides.map((where) => `${rule} lacks a red or a green ${where} case`)];
}

// ---- a tree on disk: scope and `no-story` ------------------------------------

const BAD = `export const look = (theme) => ({ color: theme.palette.primary.main });`;
const drawn = (name) => `export const ${name} = () => <div />;`;
/** A small repository nobody listed anywhere: what is found comes from the folders alone. */
const TREE = {
  "packages/ui/src/components/form/New/New.styles.ts": BAD,
  "packages/ui/src/components/form/New/New.look.native.ts": BAD,
  "packages/app-shell/src/react/new.ts": BAD,
  "packages/report-builder/src/react/new.ts": BAD,
  "packages/payments/frontend/src/new.ts": BAD,
  "packages/ui/src/tokens/new.ts": BAD,
  "packages/ui/src/components/form/New/New.test.ts": BAD,
  "packages/ui/src/index.ts": `export * from './components/form/Told'; export * from './components/form/Nested'; export { Untold, renderRow, Sizes, type Shape } from './components/form/Untold/Untold';`,
  "packages/ui/src/index.native.ts": `export { Told } from './components/form/Told/Told'; export { OnlyNative } from './components/form/OnlyNative/OnlyNative';`,
  "packages/ui/src/components/form/Told/index.ts": `export * from './Told';`,
  "packages/ui/src/components/form/Told/Told.tsx": drawn("Told"),
  "packages/ui/src/components/form/Told/Told.native.tsx": drawn("Told"),
  "packages/ui/src/components/form/Told/Told.stories.tsx": `import { Told } from './Told'; /* Untold */ export const A = () => <Told />;`,
  "packages/ui/src/components/form/Untold/Untold.tsx": `${drawn("Untold")} ${drawn("renderRow")} export const Sizes = { small: 1 }; export type Shape = string;`,
  "packages/ui/src/components/form/Nested/index.ts": `export * from './Nested';`,
  "packages/ui/src/components/form/Nested/Nested.tsx": `export const Nested = styled('div')({ margin: 0 });`,
  "packages/ui/src/components/form/OnlyNative/OnlyNative.native.tsx": drawn("OnlyNative"),
};
const FOUND_IN_TREE = [
  "packages/app-shell/src/react/new.ts — role-ink ×1",
  "packages/payments/frontend/src/new.ts — role-ink ×1",
  "packages/report-builder/src/react/new.ts — role-ink ×1",
  "packages/ui/src/components/form/Nested/Nested.tsx — no-story ×1",
  "packages/ui/src/components/form/New/New.look.native.ts — role-ink ×1",
  "packages/ui/src/components/form/New/New.styles.ts — role-ink ×1",
  "packages/ui/src/components/form/OnlyNative/OnlyNative.native.tsx — no-story ×1",
  "packages/ui/src/components/form/Untold/Untold.tsx — no-story ×1",
];

/** The findings of {@link TREE}, read from a temporary folder that is removed again. */
export function findingsOfNewTree() {
  const root = mkdtempSync(join(tmpdir(), "ui-tokens-selftest-"));
  try {
    for (const [path, source] of Object.entries(TREE)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), source);
    }
    return collectFindings(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

/** Every colour rule that did not bite, or bit the wrong thing. `tree` is {@link findingsOfNewTree}'s answer. */
export function colourFailures(tree) {
  const failures = Object.entries(CASES).flatMap(([rule, cases]) => fixtureFailures(rule, cases));
  failures.push(...EXACT.flatMap(exactFailures));
  // `no-story` reads a whole tree, so its red and green cases, web and native, are in TREE.
  for (const rule of COLOUR_RULES.filter((r) => r !== "no-story" && !(r in CASES))) failures.push(`${rule} has no fixture`);
  const found = [...tree.counts].map(([key, n]) => `${key} ×${n}`).sort();
  if (JSON.stringify(found) !== JSON.stringify(FOUND_IN_TREE)) {
    failures.push(`a new tree: expected\n      ${FOUND_IN_TREE.join("\n      ")}\n    got\n      ${found.join("\n      ")}`);
  }
  return failures;
}
