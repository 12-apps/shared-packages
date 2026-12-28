// @vitest-environment node
/* eslint-disable test-flakiness/no-unmocked-fs -- the filesystem IS the
   subject: both scripts are plain node programs that read a package from disk,
   so these tests build a miniature package and run the real scripts on it.
   Every path is inside a per-test mkdtemp directory. */
/**
 * `scripts/native-parity.mjs`, run as CI runs it, one broken package per rule.
 * The script finds its package from its own path, so a copy inside the fixture
 * reads the fixture.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { describe, expect, it } from 'vitest';

const SCRIPTS = `${process.cwd()}/scripts`;

const BUTTON = 'src/form/Button/index.native.ts';
const BOX = 'src/layout/Box/index.native.ts';
/** The web sources of the fixture's subpaths; `layout/Grid` is not ported. */
const WEB = {
  'form/Button': 'src/form/Button/index.ts',
  'layout/Box': 'src/layout/Box/index.ts',
  'layout/Grid': 'src/layout/Grid/index.ts',
};

/** A package with two ported subpaths that breaks no rule. */
function fixture(files: Record<string, string> = {}) {
  const root = mkdtempSync(join(tmpdir(), 'native-parity-'));
  const all: Record<string, string> = {
    'entries.json': JSON.stringify(WEB),
    'entries.native.json': JSON.stringify({ 'form/Button': BUTTON, 'layout/Box': BOX }),
    [BUTTON]: "export { Button } from './Button.native';\nexport { SIZE } from './Button.metrics';\n",
    'src/form/Button/Button.stories.tsx':
      "export const Plain: Story = {};\nexport const Dom: Story = { tags: ['native-skip'] };\n",
    'src/form/Button/NATIVE-NOTES.md': '# Gaps\n\n- No hover.\n',
    [BOX]: "export { Box } from './Box.native';\n",
    ...files,
  };
  for (const [path, content] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  mkdirSync(join(root, 'scripts'), { recursive: true });
  for (const script of ['native-parity.mjs', 'sync-exports.mjs']) {
    copyFileSync(join(SCRIPTS, script), join(root, 'scripts', script));
  }
  return root;
}

function run(root: string, script: string, args: string[] = [], summary = '') {
  const result = spawnSync(process.execPath, [`scripts/${script}`, ...args], {
    cwd: root,
    encoding: 'utf8',
    // Set on every run: CI's own summary file must not receive a fixture's table.
    env: { ...process.env, GITHUB_STEP_SUMMARY: summary },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

const check = (root: string, summary?: string) => run(root, 'native-parity.mjs', ['--check'], summary);

const ROW = '| `@12-apps/ui/form/Button` | 1 | 1 | No hover. |';

describe('native-parity: the table is printed, never committed', () => {
  it('passes with no NATIVE.md, prints the table and adds it to the job summary', () => {
    const root = fixture({ 'summary.md': 'earlier step\n' });
    const result = check(root, join(root, 'summary.md'));

    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Ported: **2 of 3**');
    expect(result.stdout).toContain(ROW);
    const summary = readFileSync(join(root, 'summary.md'), 'utf8');
    expect(summary).toContain('earlier step\n## Native parity');
    expect(summary).toContain(ROW);
    expect(existsSync(join(root, 'NATIVE.md'))).toBe(false);
  });

  it('prints the table without --check, and writes neither NATIVE.md nor the summary', () => {
    const root = fixture({ 'NATIVE.md': 'by hand\n' });
    const result = run(root, 'native-parity.mjs', [], join(root, 'summary.md'));

    expect(result.status).toBe(0);
    expect(result.stdout).toContain(ROW);
    expect(readFileSync(join(root, 'NATIVE.md'), 'utf8')).toBe('by hand\n');
    expect(existsSync(join(root, 'summary.md'))).toBe(false);
  });
});

describe('native-parity: the native-skip count', () => {
  it('counts a tag written in double quotes as one written in single quotes', () => {
    const root = fixture({
      'src/form/Button/Button.stories.tsx':
        'export const Plain: Story = {};\n' +
        "export const Single: Story = { tags: ['native-skip'] };\n" +
        'export const Double: Story = { tags: ["autodocs", "native-skip"] };\n' +
        'export const Other: Story = { tags: ["autodocs"] };\n',
    });
    const result = check(root);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('| `@12-apps/ui/form/Button` | 2 | 2 | No hover. |');
  });

  it('counts every story of a file as skipped when its meta carries the tag', () => {
    const root = fixture({
      'src/form/Button/Button.stories.tsx':
        'const meta: Meta<typeof Button> = {\n' +
        "  title: 'Form/Button',\n" +
        "  tags: ['autodocs', 'native-skip'],\n" +
        '};\n' +
        'export default meta;\n' +
        'export const Plain: Story = {};\n' +
        "export const Dom: Story = { tags: ['native-skip'] };\n" +
        'export const Other: Story = { tags: ["autodocs"] };\n',
      // A second file whose meta has no tag keeps its per-story count.
      'src/form/Button/Button.test.stories.tsx':
        'const meta = {\n  title: "Form/Button/Tests",\n  tags: ["autodocs", "test"],\n} satisfies Meta;\n' +
        'export default meta;\n' +
        'export const Shared: Story = {};\n' +
        'export const Skipped: Story = { tags: ["native-skip"] };\n',
    });
    const result = check(root);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('| `@12-apps/ui/form/Button` | 1 | 4 | No hover. |');
  });

  it('reads no meta tag from code outside the meta', () => {
    const root = fixture({
      'src/form/Button/Button.stories.tsx':
        "const helperTags = { tags: ['native-skip'] };\n" +
        "const meta: Meta = { title: 'Form/Button', tags: ['autodocs'] };\n" +
        'export default meta;\n' +
        "const domOnly = { tags: ['native-skip'] };\n" +
        'export const Plain: Story = {};\n' +
        'export const Other: Story = {};\n',
    });

    expect(check(root).stdout).toContain('| `@12-apps/ui/form/Button` | 2 | 0 | No hover. |');
  });

  it('counts no tag whose quotes do not match', () => {
    const root = fixture({
      'src/form/Button/Button.stories.tsx':
        'export const Plain: Story = {};\n' + 'export const Mixed: Story = { tags: [\'native-skip"] };\n',
    });

    expect(check(root).stdout).toContain('| `@12-apps/ui/form/Button` | 2 | 0 | No hover. |');
  });
});

describe('native-parity: the rules --check keeps', () => {
  it('fails for a subpath that entries.json does not list', () => {
    const root = fixture({ 'entries.json': JSON.stringify({ 'form/Button': 'x' }) });
    const result = check(root);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('layout/Box: in entries.native.json but not entries.json');
  });

  it('fails for a native entry with no native file', () => {
    const missing = 'src/layout/Grid/index.native.ts';
    const root = fixture({
      'entries.native.json': JSON.stringify({ 'form/Button': BUTTON, 'layout/Grid': missing }),
    });
    const result = check(root);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`layout/Grid: native entry ${missing} does not exist`);
  });

  it('fails for a value re-export from the web file beside a .native twin', () => {
    const root = fixture({
      [BOX]: "export { Box } from './Box';\n",
      'src/layout/Box/Box.native.tsx': '',
    });
    const result = check(root);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('re-exports values from "./Box" although "./Box.native" exists');
  });

  it('fails for the same re-export written with double quotes', () => {
    const root = fixture({
      [BOX]: 'export { Box } from "./Box";\n',
      'src/layout/Box/Box.native.tsx': '',
    });
    const result = check(root);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('re-exports values from "./Box" although "./Box.native" exists');
  });

  it.each(['@mui/material', '@emotion/react', 'react-dom'])(
    'fails for a native declaration that imports %s',
    (specifier) => {
      const root = fixture({
        'dist/types-native/layout/Box/Box.d.ts': `import type { X } from '${specifier}';\n`,
      });
      const result = check(root);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain(`dist/types-native/layout/Box/Box.d.ts imports "${specifier}"`);
    },
  );

  it('fails for an unsorted entries.native.json, naming the key and the command', () => {
    const root = fixture({
      'entries.native.json': JSON.stringify({ 'layout/Box': BOX, 'form/Button': BUTTON }),
    });
    const result = check(root);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('"form/Button" comes after "layout/Box". Run "pnpm exports:sync"');
  });
});

describe('native-parity: every public native file has its line', () => {
  // One row per shape an entry takes: the public subpath, its web source and
  // the native file that answers for it.
  it.each([
    ['form/Menu', 'src/form/Menu/index.ts', 'src/form/Menu/index.native.ts'],
    ['form/Select/menu', 'src/form/Select/menu.ts', 'src/form/Select/menu.native.ts'],
    ['tokens', 'src/tokens/scales.ts', 'src/tokens/index.native.ts'],
    ['index', 'src/index.ts', 'src/index.native.ts'],
    ['charts', 'src/charts/index.ts', 'src/charts/index.native.ts'],
  ])('fails when %s has no line, before and after exports:sync, and passes with it', (subpath, web, native) => {
    const listed = { 'form/Button': BUTTON, 'layout/Box': BOX };
    const root = fixture({
      'entries.json': JSON.stringify({ ...WEB, [subpath]: web }),
      'package.json': '{}',
      'src/icons/glyphs/Close.ts': '',
      [native]: '',
    });
    const message =
      `${subpath}: ${native} exists but entries.native.json has no line for it. ` +
      `Add "${subpath}": "${native}" there and run "pnpm exports:sync".`;

    const dropped = check(root);
    expect(dropped.status).toBe(1);
    expect(dropped.stderr).toContain(message);

    expect(run(root, 'sync-exports.mjs').status).toBe(0);
    expect(check(root).stderr).toContain(message);

    writeFileSync(join(root, 'entries.native.json'), JSON.stringify({ ...listed, [subpath]: native }));
    expect(run(root, 'sync-exports.mjs').status).toBe(0);
    expect(check(root)).toMatchObject({ status: 0, stderr: '' });
  });

  it('passes with a native helper that is no public subpath', () => {
    const root = fixture({
      // A `.native` twin of a private module, and a private folder's barrel.
      'src/layout/Box/Box.native.tsx': '',
      'src/layout/Box/use-box.native.ts': '',
      'src/layout/Box/parts/index.native.ts': '',
      // Beside a public source that is not the folder's subpath.
      'src/mui/index.native.ts': '',
      'entries.json': JSON.stringify({ ...WEB, 'mui/Box': 'src/mui/Box.ts' }),
    });

    expect(check(root)).toMatchObject({ status: 0, stderr: '' });
  });
});

describe('exports:sync', () => {
  it('sorts entries.native.json into an order --check accepts', () => {
    const root = fixture({
      'entries.native.json': JSON.stringify({ 'layout/Box': BOX, 'form/Button': BUTTON }),
      'package.json': '{}',
      'src/icons/glyphs/Close.ts': '',
    });

    expect(run(root, 'sync-exports.mjs').status).toBe(0);
    expect(readFileSync(join(root, 'entries.native.json'), 'utf8')).toBe(
      `${JSON.stringify({ 'form/Button': BUTTON, 'layout/Box': BOX }, null, 2)}\n`,
    );
    expect(check(root).status).toBe(0);
  });
});
