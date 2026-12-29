// What a consumer's bundle gets for an icon, read off the BUILT package (FUT-7892).
//
// `<Icon name>` looks its glyph up in one table every importer of `Icon` loads;
// `<Icon glyph>` draws a glyph imported from its own module. That split only
// holds if one glyph does not bring another and `Icon` brings none of them, and
// nothing in the source can show it: it depends on what tsup made of the
// modules. So this bundles three small consumers against `dist`, resolved
// through `package.json#exports`, and reads which modules went in.
//
// Usage: node scripts/check-icon-bundles.mjs   (after `pnpm build`)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync } from 'node:zlib';

import { build } from 'vite';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXPORTS = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).exports;
const SELF = '@12-apps/ui/';
const GLYPH_DIR = '/dist/_internal/icons/glyphs/';
/** The consumer's file: served by the plugin below, never on disk. */
const ENTRY = join(ROOT, 'icon-consumer.js');

/** The glyphs a piece of built code carries, wherever tsup put them. */
const glyphsIn = (code) => [...code.matchAll(/name: "(\w+)",\s+paths: \[/g)].map(([, name]) => name);

/** The built file a subpath of this package resolves to; `native` is Metro's reading. */
function builtFile(subpath, native) {
  const star = '/icons/glyphs/';
  const isGlyph = `/${subpath}`.startsWith(star);
  const target = EXPORTS[isGlyph ? `.${star}*` : `./${subpath}`];
  const file = (native && target['react-native']?.default) || target.default;
  return join(ROOT, isGlyph ? file.replaceAll('*', () => subpath.slice(star.length - 1)) : file);
}

/** Bundles `source` and says which of the package's files went in, and their size. */
async function bundle(source, native) {
  const { output } = await build({
    root: ROOT,
    configFile: false,
    logLevel: 'error',
    build: {
      write: false,
      minify: 'esbuild',
      lib: { entry: ENTRY, formats: ['es'] },
      // Only this package's own weight: React, MUI and react-native are the host's.
      rollupOptions: { external: (id) => /^[^./]/.test(id) && !id.startsWith(SELF) },
    },
    plugins: [
      {
        name: 'icon-consumer',
        enforce: 'pre',
        resolveId: (id) => (id === ENTRY ? id : id.startsWith(SELF) ? builtFile(id.slice(SELF.length), native) : null),
        load: (id) => (id === ENTRY ? source : null),
      },
    ],
  }).then((result) => [result].flat()[0]);
  const code = output.map((chunk) => chunk.code ?? '').join('');
  return {
    bytes: Buffer.byteLength(code),
    brotli: brotliCompressSync(code).length,
    glyphs: output.flatMap((chunk) => Object.values(chunk.modules ?? {})).flatMap(({ code: kept }) => glyphsIn(kept ?? '')),
  };
}

if (!existsSync(join(ROOT, GLYPH_DIR))) {
  console.error('ui icons: no built glyphs in dist. Run "pnpm build" first.');
  process.exit(1);
}

const GLYPH = 'LockOpenOutlined';
const ICON = `export { Icon } from '${SELF}icons';`;
const ONE = `export { default as glyph } from '${SELF}icons/glyphs/${GLYPH}';`;
const CONSUMERS = [
  ['one glyph', ONE, [GLYPH]],
  ['Icon by name', ICON, []],
  ['Icon and one glyph', `${ICON}\n${ONE}`, [GLYPH]],
];

const failures = [];
const RUNS = [false, true].flatMap((native) => CONSUMERS.map((consumer) => [native, ...consumer]));
for (const [native, label, source, wanted] of RUNS) {
  const { bytes, brotli, glyphs } = await bundle(source, native);
  const title = `${native ? 'native' : 'web'}, ${label}`;
  console.log(`ui icons: ${title}: ${bytes} B, ${brotli} B brotli`);
  if (JSON.stringify(glyphs) !== JSON.stringify(wanted)) {
    failures.push(`${title}: brings ${glyphs.length} glyph module(s) (${glyphs.slice(0, 5).join(', ')}), expected ${wanted.length}`);
  }
}

/** Every built file reached from `file` through static imports. */
function reached(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, spec] of readFileSync(file, 'utf8').matchAll(/^(?:import|export|\}).*?["'](\.[^"']+)["'];$/gm)) {
    reached(resolve(dirname(file), spec), seen);
  }
  return seen;
}

// Metro does not tree-shake: it loads every module a file imports, used or not.
// So the same promise is read a second time over whole files, for every glyph.
const carried = (file) => [...reached(file)].flatMap((path) => glyphsIn(readFileSync(path, 'utf8')));
const names = readdirSync(join(ROOT, GLYPH_DIR))
  .filter((file) => file.endsWith('.js'))
  .map((file) => file.replace(/\.js$/, ''));
const leaking = names.filter((name) => carried(builtFile(`icons/glyphs/${name}`, true)).join() !== name);
if (leaking.length > 0) {
  failures.push(`${leaking.length} glyph(s) reach something other than their own path: ${leaking.slice(0, 5).join(', ')}`);
}
for (const native of [false, true]) {
  const brought = carried(builtFile('icons', native));
  if (brought.length > 0) failures.push(`Icon (${native ? 'native' : 'web'}) reaches ${brought.length} glyph module(s): ${brought.slice(0, 5).join(', ')}`);
}
// `GlyphIcon` is for a host that draws only its own glyphs: on the web it must
// not bring the table `Icon` looks a name up in. (A device's is `Icon` itself.)
const TABLE = 'src/icons/paths.generated.ts';
const bringsTable = (subpath) => [...reached(builtFile(subpath, false))].some((path) => readFileSync(path, 'utf8').includes(TABLE));
if (!bringsTable('icons')) failures.push(`the table of names was not found in the build: no file is stamped ${TABLE}`);
if (bringsTable('icons/GlyphIcon')) failures.push('GlyphIcon (web) brings the table of names');

if (failures.length > 0) {
  console.error(`ui icons: ${failures.join('\nui icons: ')}`);
  process.exit(1);
}
console.log(`ui icons: ${names.length} built glyphs, each bringing only its own path.`);
