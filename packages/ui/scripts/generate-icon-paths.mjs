// `src/icons/paths.generated.ts` and `src/icons/glyphs/*.ts` are GENERATED from
// `src/icons/glyphs.json` and `src/icons/importable-glyphs.json`. This writes them.
//
// The web components draw their glyphs with `@mui/icons-material`, which is an
// SVG path per icon behind MUI's `SvgIcon`. A native component cannot import
// that module (it renders a DOM `<svg>` through emotion), but it CAN draw the
// same path through `react-native-svg` — and "the same path" is the only way a
// native close button is the web close button rather than a look-alike from a
// different icon set.
//
// So the path data is read out of the installed `@mui/icons-material` and
// written here as plain strings, in two forms:
//
//   glyphs.json             `<Icon name="…" />`: one table, `paths.generated.ts`,
//                           that every importer of `Icon` loads. Keep it short.
//   importable-glyphs.json  `<Icon glyph={…} />`: one module per glyph under
//                           `glyphs/`, so a screen loads only the ones it
//                           imports. A new icon goes HERE (FUT-7892).
//
// The names in `glyphs.json` get a module too, so any glyph can be imported.
// Adding an icon is one line in the list and a re-run; `--check` fails CI if a
// generated file has drifted, is missing, or has left the lists, which is what happens when someone edits the generated file by hand
// or bumps `@mui/icons-material` to a release that redrew a glyph.
//
// Usage:
//   node scripts/generate-icon-paths.mjs           # write the generated files
//   node scripts/generate-icon-paths.mjs --check   # fail if it has drifted (CI)
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GLYPHS = join(PACKAGE_ROOT, 'src/icons/glyphs.json');
const IMPORTABLE = join(PACKAGE_ROOT, 'src/icons/importable-glyphs.json');
const GLYPH_DIR = join(PACKAGE_ROOT, 'src/icons/glyphs');
const OUTPUT = join(PACKAGE_ROOT, 'src/icons/paths.generated.ts');

const check = process.argv.includes('--check');
const require = createRequire(join(PACKAGE_ROOT, 'package.json'));

/** @type {string[]} */
const names = JSON.parse(readFileSync(GLYPHS, 'utf8'));

/**
 * Shipped name -> the @mui/icons-material module it is read from, for a glyph
 * whose MUI name the vocabulary-portability gate refuses in shipped source
 * (`restaurant` is a domain noun). Every other glyph ships under its MUI name.
 */
const ALIASES = { ForkKnife: 'Restaurant' };

/**
 * The icon module is CJS that calls `createSvgIcon(<path d="…"/>, 'Name')`.
 * Loading it would need React and JSX runtime; reading the shapes out of the
 * source is enough and keeps this script dependency-free. Icons with several
 * shapes (a few outlined variants) are captured as every shape in order.
 *
 * A shape is a `<path>` or a `<circle>`: PrintOutlined draws its dot as a
 * circle, and reading only `d` dropped it (FUT-6887). A circle is written as
 * the path that draws the same disc, two half-circle arcs, so both renderers
 * still draw a list of paths.
 */
const SHAPE = /jsx\)\("(path|circle)",\s*\{([^}]*)\}/g;

/** The `name: "value"` attribute of a shape's props source, or throws. */
function attribute(props, name, file) {
  const match = new RegExp(`\\b${name}:\\s*"([^"]+)"`).exec(props);
  if (!match) throw new Error(`generate-icon-paths: a shape without ${name} in ${file}`);
  return match[1];
}

/** The path that draws the circle at (cx, cy) of radius r: two arcs from its left edge. */
function circlePath(cx, cy, r) {
  return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
}

/** What a list of filled paths can carry. Anything else would be dropped in silence. */
const READABLE = {
  path: ['d'],
  circle: ['cx', 'cy', 'r'],
};

/**
 * Glyphs whose shapes sit in a `<g fillRule="evenodd">`, each compared as
 * pixels under both fill rules and found identical, so the group is dropped.
 */
const SAME_WITHOUT_EVENODD = new Set(['AdminPanelSettingsOutlined']);

/** Refuses a module that draws with something `pathsFor` does not read (an opacity, a transform, a polygon). */
function assertReadable(name, source, file) {
  const start = source.indexOf('_createSvgIcon.default)(');
  if (start < 0) throw new Error(`generate-icon-paths: no createSvgIcon call in ${file}`);
  const drawing = source.slice(start);
  const elements = [...drawing.matchAll(/jsxs?\)\("(\w+)"/g)].map(([, element]) => element);
  const attributes = [...drawing.matchAll(/^\s+"?([\w-]+)"?:/gm)].map(([, prop]) => prop);
  const evenodd = SAME_WITHOUT_EVENODD.has(name);
  const known = new Set([...Object.values(READABLE).flat(), ...(evenodd ? ['fillRule', 'children'] : [])]);
  const unread = [
    ...elements.filter((element) => !(element in READABLE) && !(evenodd && element === 'g')),
    ...attributes.filter((prop) => !known.has(prop)),
  ];
  if (unread.length > 0) {
    throw new Error(`generate-icon-paths: ${file} draws with ${[...new Set(unread)].join(', ')}, which a list of paths cannot carry`);
  }
}

function pathsFor(name) {
  const file = require.resolve(`@mui/icons-material/${ALIASES[name] ?? name}`);
  const source = readFileSync(file, 'utf8');
  assertReadable(name, source, file);
  const paths = [...source.matchAll(SHAPE)].map(([, kind, props]) =>
    kind === 'path'
      ? attribute(props, 'd', file)
      : circlePath(Number(attribute(props, 'cx', file)), Number(attribute(props, 'cy', file)), Number(attribute(props, 'r', file))),
  );
  if (paths.length === 0) {
    throw new Error(`generate-icon-paths: no <path> or <circle> found in ${file}`);
  }
  return paths;
}

const entries = [...names]
  .sort((a, b) => a.localeCompare(b))
  .map((name) => `  ${name}: ${JSON.stringify(pathsFor(name))},`)
  .join('\n');

const expected = `// GENERATED by scripts/generate-icon-paths.mjs from src/icons/glyphs.json.
// Do not edit: run \`pnpm icons:generate\`; \`pnpm icons:check\` fails CI on drift.
//
// Each entry is the \`d\` of every <path> in the matching @mui/icons-material
// module (a <circle> as the path that draws it), in a 24x24 viewBox — the
// SAME geometry the web renders through SvgIcon, so the native Icon draws the
// identical glyph.

/** Path data per glyph, in a 0 0 24 24 viewBox. */
export const ICON_PATHS = {
${entries}
} as const;

export type IconName = keyof typeof ICON_PATHS;

export const ICON_NAMES = Object.keys(ICON_PATHS) as readonly IconName[];
`;

/**
 * One module per glyph: plain data with no React in it, so the web and the
 * native `Icon` draw the same file. The module boundary IS the split: Metro
 * does not tree-shake, so a barrel of glyphs would bring all of them.
 */
const glyphModule = (name) => `// GENERATED by scripts/generate-icon-paths.mjs. Do not edit: run \`pnpm icons:generate\`.
import type { IconGlyph } from '../Icon.types';

const glyph: IconGlyph = {
  name: ${JSON.stringify(name)},
  paths: ${JSON.stringify(pathsFor(name))},
};

export default glyph;
`;

/** @type {string[]} */
const importable = JSON.parse(readFileSync(IMPORTABLE, 'utf8'));
const repeated = importable.filter((name, index) => names.includes(name) || importable.indexOf(name) !== index);
if (repeated.length > 0) {
  throw new Error(`generate-icon-paths: listed twice across glyphs.json and importable-glyphs.json: ${repeated.join(', ')}`);
}

for (const [shipped, muiName] of Object.entries(ALIASES)) {
  if ([...names, ...importable].includes(muiName)) {
    throw new Error(`generate-icon-paths: ${muiName} ships as ${shipped}: list that name instead`);
  }
  if (existsSync(join(dirname(require.resolve(`@mui/icons-material/${muiName}`)), `${shipped}.js`))) {
    throw new Error(`generate-icon-paths: @mui/icons-material has its own ${shipped} now: rename the alias of ${muiName}`);
  }
}

/** Every generated file: its path -> what it must hold. */
const files = new Map([
  [OUTPUT, expected],
  ...[...names, ...importable].map((name) => [join(GLYPH_DIR, `${name}.ts`), glyphModule(name)]),
]);

/** A module in the folder whose glyph is on neither list. */
const stale = (existsSync(GLYPH_DIR) ? readdirSync(GLYPH_DIR) : [])
  .map((file) => join(GLYPH_DIR, file))
  .filter((file) => !files.has(file));

const summary = `${names.length} glyphs by name, ${files.size - 1} importable`;

if (check) {
  const drifted = [...files]
    .filter(([file, content]) => !existsSync(file) || readFileSync(file, 'utf8') !== content)
    .map(([file]) => file)
    .concat(stale);
  if (drifted.length > 0) {
    console.error(
      `ui icons: DRIFT — ${drifted.length} file(s) do not match the two lists and the installed @mui/icons-material:\n` +
        `${drifted.slice(0, 20).map((file) => `  ${relative(PACKAGE_ROOT, file)}`).join('\n')}\n` +
        'Run "pnpm icons:generate" and commit the result.',
    );
    process.exit(1);
  }
  console.log(`ui icons: ${summary}, in sync.`);
} else {
  mkdirSync(GLYPH_DIR, { recursive: true });
  for (const file of stale) rmSync(file);
  for (const [file, content] of files) writeFileSync(file, content);
  console.log(`ui icons: wrote ${summary}.`);
}
