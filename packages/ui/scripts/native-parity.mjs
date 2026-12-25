// The NATIVE PARITY LEDGER: which subpaths render on React Native, and what
// each still owes. The table is PRINTED, never committed: a committed count and
// rows put every open native PR in conflict with the next one that merged.
// `--check` fails CI on a broken rule, and the list is read from the sources
// each time, so it cannot drift.
//
// The rules:
//   - a public subpath whose native file exists has a line in
//     `entries.native.json`, or the port would not ship;
//   - the subpath is also in `entries.json`, and the native entry file exists;
//   - no `index.native.ts` re-exports values from a module that has a `.native`
//     twin (a barrel that re-exports the web file would ship MUI to Metro);
//   - `entries.native.json` is sorted by key, so two new entries land in two
//     places instead of both at the end of the file;
//   - no declaration in `dist/types-native` imports a web-only package.
//
// The table also says, per subpath:
//   - which story files the native Storybook will pick up, and how many stories
//     in them are tagged `native-skip` (DOM-only assertions the native
//     test-runner excludes) — so the number of shared tests actually proving
//     parity is printed, not assumed;
//   - the component's `NATIVE-NOTES.md`, if any, for known rendering gaps.
//
// Usage:
//   node scripts/native-parity.mjs           # print the table
//   node scripts/native-parity.mjs --check   # the same, as the CI gate: also adds
//                                            # the table to GITHUB_STEP_SUMMARY
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const check = process.argv.includes('--check');
const entries = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'entries.json'), 'utf8'));
const nativeEntries = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'entries.native.json'), 'utf8'));

const problems = [];

// Plain code-unit order, the order `sync-exports.mjs` writes.
const keys = Object.keys(nativeEntries);
const misplaced = keys.findIndex((key, index) => index > 0 && key < keys[index - 1]);
if (misplaced > 0) {
  problems.push(
    `entries.native.json is not sorted: "${keys[misplaced]}" comes after "${keys[misplaced - 1]}". Run "pnpm exports:sync" and commit the result.`,
  );
}

// Read from `entries.json`, so a helper `.native` file is not asked for. The
// native file sits beside the web one under the same name; a folder's own
// subpath may also answer from its `index.native.ts` (`tokens` has `scales.ts`).
for (const [subpath, source] of Object.entries(entries)) {
  if (subpath in nativeEntries) continue;
  const candidates = [source.replace(/\.tsx?$/, '.native.ts')];
  if (dirname(source) === `src/${subpath}`) candidates.push(`src/${subpath}/index.native.ts`);
  const native = candidates.find((file) => existsSync(join(PACKAGE_ROOT, file)));
  if (native) {
    problems.push(
      `${subpath}: ${native} exists but entries.native.json has no line for it. Add "${subpath}": "${native}" there and run "pnpm exports:sync".`,
    );
  }
}

// A tag list carrying the tag: `tags: [..., 'native-skip', ...]`, in either
// quote (a folder formatted with double quotes writes "native-skip").
const NATIVE_SKIP = /tags:\s*\[[^\]]*(['"])native-skip\1/;

/**
 * The file's meta: from `const meta` (or `export default {`) to its
 * `export default meta`, or else to the first story export. Storybook gives a
 * meta's tags to every story in the file, so a tag there skips them all; code
 * around the meta (helpers, fixtures) is not read.
 */
function metaSource(source, firstStory) {
  const start = source.search(/^(?:const meta\b|export default \{)/m);
  if (start < 0) return '';
  const rest = source.slice(start);
  const exported = rest.search(/^export default meta\b/m);
  const story = firstStory > start ? firstStory - start : -1;
  const ends = [exported, story].filter((at) => at > 0);
  return ends.length > 0 ? rest.slice(0, Math.min(...ends)) : rest;
}

/** Story exports in a file, and how many carry the `native-skip` tag. */
function storyCounts(file) {
  const source = readFileSync(file, 'utf8');
  const exported = [...source.matchAll(/^export const (\w+): Story\b/gm)].map((m) => m[1]);
  const starts = exported.map((name) => source.indexOf(`export const ${name}:`));
  if (NATIVE_SKIP.test(metaSource(source, starts.length > 0 ? starts[0] : -1))) {
    return { total: exported.length, skipped: exported.length };
  }
  // Otherwise counted per story by slicing the source between consecutive exports.
  let skipped = 0;
  for (let index = 0; index < exported.length; index += 1) {
    const to = index + 1 < exported.length ? starts[index + 1] : source.length;
    if (NATIVE_SKIP.test(source.slice(starts[index], to))) skipped += 1;
  }
  return { total: exported.length, skipped };
}

const rows = Object.entries(nativeEntries).map(([subpath, source]) => {
  if (!(subpath in entries)) problems.push(`${subpath}: in entries.native.json but not entries.json`);
  const abs = join(PACKAGE_ROOT, source);
  if (!existsSync(abs)) problems.push(`${subpath}: native entry ${source} does not exist`);
  const dir = dirname(abs);

  // A value re-export from a module that HAS a `.native` twin must name the
  // twin: `from './Box'` where `Box.native.tsx` exists is the web component
  // shipped to Metro. Renderer-free modules (metrics, generated paths, the
  // shared resolver) have no twin and pass.
  const barrel = existsSync(abs) ? readFileSync(abs, 'utf8') : '';
  for (const m of barrel.matchAll(/^export \{[^}]*\} from (['"])([^'"]+)\1;/gm)) {
    const spec = m[2];
    if (/\.native$/.test(spec)) continue;
    const twin = ['.ts', '.tsx'].some((ext) => existsSync(join(dir, `${spec}.native${ext}`)));
    if (twin) problems.push(`${subpath}: ${source} re-exports values from "${spec}" although "${spec}.native" exists — that ships the web renderer to Metro`);
  }

  const stories = (existsSync(dir) ? readdirSync(dir) : []).filter((f) => /\.stories\.tsx?$/.test(f) && !/\.server\./.test(f));
  const counts = stories.map((f) => storyCounts(join(dir, f))).reduce(
    (acc, c) => ({ total: acc.total + c.total, skipped: acc.skipped + c.skipped }),
    { total: 0, skipped: 0 },
  );
  const notesFile = join(dir, 'NATIVE-NOTES.md');
  const notes = existsSync(notesFile)
    ? readFileSync(notesFile, 'utf8').split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2).trim())
    : [];

  return {
    subpath,
    stories: counts.total,
    skipped: counts.skipped,
    shared: counts.total - counts.skipped,
    notes,
  };
});

const total = Object.keys(entries).length;
const ported = rows.length;
const header = `Ported: **${ported} of ${total}** public subpaths carry a \`react-native\` condition.\n\n` +
  '| subpath | shared stories run natively | skipped (`native-skip`) | known gaps |\n' +
  '|---|---|---|---|\n';
const body = rows
  .map((r) => `| \`@12-apps/ui/${r.subpath}\` | ${r.shared} | ${r.skipped} | ${r.notes.length ? r.notes.join('; ') : '—'} |`)
  .join('\n');
const table = `${header}${body}`;

// The declarations Metro's TypeScript reads must not import a web-only package:
// a native consumer has no `@mui/material` to resolve one against. Checked
// whenever the build has run (the lane that lints without building skips it).
const nativeTypes = join(PACKAGE_ROOT, 'dist/types-native');
if (existsSync(nativeTypes)) {
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.d.ts') ? [join(dir, e.name)] : [],
    );
  for (const file of walk(nativeTypes)) {
    const text = readFileSync(file, 'utf8');
    const hit = text.match(/from ['"](@mui\/[^'"]+|@emotion\/[^'"]+|react-dom[^'"]*)['"]/);
    if (hit) problems.push(`${file.slice(PACKAGE_ROOT.length + 1)} imports "${hit[1]}" — a native consumer cannot resolve it`);
  }
}

if (problems.length > 0) {
  console.error('ui native parity: PROBLEMS');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

console.log(table);

if (check) {
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Native parity\n\n${table}\n`);
  }
  console.log(`\nui native parity: clean — ${ported}/${total} subpaths, ${rows.reduce((n, r) => n + r.shared, 0)} shared stories run natively.`);
}
