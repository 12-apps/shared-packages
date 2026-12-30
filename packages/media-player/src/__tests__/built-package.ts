import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build, type Options } from 'tsup';

/**
 * The package as it ships: its real `tsup.config.ts` run into a temporary directory, without the
 * declarations, with each entry found through the `exports` of `package.json`.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// The built files and the manifests are what is under test.
// eslint-disable-next-line test-flakiness/no-unmocked-fs
const read = (file: string): string => readFileSync(file, 'utf8');

type ExportEntry = { default: string; 'react-native'?: { default: string } };

/** The `exports` of the package in `dir`. */
export const exportsOf = (dir: string): Record<string, ExportEntry | undefined> =>
  (JSON.parse(read(join(dir, 'package.json'))) as { exports: Record<string, ExportEntry | undefined> }).exports;

const SPECIFIER = /(?:\bfrom|\bimport)\s*\(?\s*["']([^"']+)["']/g;

/** `file` and every file it reaches, with its code; a bare specifier is kept by name, with no code. */
export function closure(file: string, seen = new Map<string, string>()): Map<string, string> {
  if (seen.has(file)) return seen;
  const code = read(file).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
  seen.set(file, code);
  for (const [, specifier = ''] of code.matchAll(SPECIFIER)) {
    if (specifier.startsWith('.')) closure(join(dirname(file), specifier), seen);
    else seen.set(specifier, '');
  }
  return seen;
}

export function builtPackage(name: string) {
  // Under `node_modules`, so Vitest hands the built files to Node as they are, as a host would load them.
  const out = mkdtempSync(join(root, 'node_modules', `.${name}-`));
  return {
    out,
    root,
    /** The built file a subpath of the package resolves to, on the web or on a device. */
    entryFile(subpath: string, condition: 'default' | 'react-native' = 'default'): string {
      const entry = exportsOf(root)[subpath];
      const target = condition === 'default' ? entry?.default : entry?.['react-native']?.default;
      if (target === undefined) throw new Error(`package.json exports no ${subpath} (${condition})`);
      return join(out, relative('dist', target));
    },
    async build(): Promise<void> {
      const configPath = join(root, 'tsup.config.ts');
      const { default: config } = (await import(/* @vite-ignore */ configPath)) as { default: Options };
      await build({ ...config, config: false, outDir: out, dts: false, silent: true });
    },
    // The temporary directory this helper made for the build.
    // eslint-disable-next-line test-flakiness/no-unmocked-fs
    remove: (): void => rmSync(out, { recursive: true, force: true }),
  };
}
