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

/** A package with two ported subpaths that breaks no rule. */
function fixture(files: Record<string, string> = {}) {
  const root = mkdtempSync(join(tmpdir(), 'native-parity-'));
  const all: Record<string, string> = {
    'entries.json': JSON.stringify({ 'form/Button': 'x', 'layout/Box': 'x', 'layout/Grid': 'x' }),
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
