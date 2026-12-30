import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import * as web from '../index';
import * as native from '../index.native';

/**
 * `@12-apps/app-shell/react` on React Native: which names it has, and what it is
 * allowed to import. An app installs neither MUI nor `react-router-dom`, and the
 * browser sign-in of `@12-apps/auth/react` draws with MUI, so one import of any
 * of them fails the whole bundle.
 */

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

describe('the names of the native entry', () => {
  it("are the web's, less the page's own, with the native factory", () => {
    // The web's names that are about a page or a browser.
    const webOnly = ['createWebAppShell', 'useDeviceDetection'];
    const expected = Object.keys(web).filter((name) => !webOnly.includes(name));
    expect(Object.keys(native).sort()).toEqual([...expected, 'createNativeAppShell'].sort());
  });
});

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files and never write: the claim IS about what is on disk. */

/** The source with its comments removed, so a docstring naming a module does not count. */
function code(file: string): string {
  return readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

/** Every module reached through a relative import, static or not, and every package. */
function closure(file: string, files = new Set<string>(), packages = new Set<string>()) {
  if (files.has(file)) return { files, packages };
  files.add(file);
  const source = code(file).replace(/^(import|export) type [^;]*;$/gm, '');
  for (const match of source.matchAll(/(?:\bfrom\s+|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)) {
    const spec = match[1] ?? '';
    if (!spec.startsWith('.')) {
      packages.add(spec);
      continue;
    }
    const stem = join(dirname(file), spec);
    const next = ['.ts', '.tsx'].map((ext) => stem + ext).find((path) => existsSync(path));
    if (next === undefined) throw new Error(`${file} imports ${spec}, which is not a file`);
    closure(next, files, packages);
  }
  return { files, packages };
}

describe('what the native entry reaches', () => {
  const reached = closure(join(pkgRoot, 'src/react/index.native.ts'));

  it('is these packages and no other', () => {
    expect([...reached.packages].sort()).toEqual([
      '@12-apps/auth/react/session',
      '@12-apps/observability-frontend/react',
      '@12-apps/ui/data-display/Alert',
      '@12-apps/ui/data-display/ErrorState',
      '@12-apps/ui/feedback/Dialog',
      '@12-apps/ui/form/Button',
      '@12-apps/ui/layout/Stack',
      '@12-apps/ui/navigation/Link',
      '@12-apps/ui/provider',
      '@12-apps/ui/tokens',
      '@12-apps/ui/tokens/color',
      '@12-apps/ui/typography/Text',
      '@12-apps/ui/utility/Storage',
      '@tanstack/react-query',
      'react',
    ]);
  });

  it('is the native build of every module that has one, and never the web entry', () => {
    const names = [...reached.files].map((file) => file.slice(pkgRoot.length + 1));
    const twins = names.filter((name) => existsSync(join(pkgRoot, name.replace(/\.tsx?$/, '.native.ts'))));
    expect(twins).toEqual([]);
    expect(names).toContain('src/react/theme.native.ts');
    expect(names).not.toContain('src/react/index.ts');
    expect(names).not.toContain('src/react/create-web-app-shell.tsx');
    expect(names).not.toContain('src/core/chunk-recovery.ts');
  });

  it('reads the page in one guarded place only', () => {
    const page = /\b(window|document|sessionStorage|localStorage|history|location|navigator)\b/;
    const readers = [...reached.files].filter((file) => page.test(code(file)));
    expect(readers.map((file) => file.slice(pkgRoot.length + 1))).toEqual([
      'src/react/consent/terms-consent-dialog.tsx',
    ]);
  });

  it('is what the `react-native` condition names, first, and what tsup builds', () => {
    const { exports } = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')) as {
      exports: Record<string, Record<string, unknown>>;
    };
    expect(Object.keys(exports['./react'] ?? {})[0]).toBe('react-native');
    expect(exports['./react']).toEqual({
      'react-native': {
        types: './dist/react/index.native.d.ts',
        default: './dist/react/index.native.js',
      },
      types: './dist/react/index.d.ts',
      default: './dist/react/index.js',
    });
    expect(readFileSync(join(pkgRoot, 'tsup.config.ts'), 'utf8')).toContain(
      "'react/index.native': 'src/react/index.native.ts'",
    );
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
