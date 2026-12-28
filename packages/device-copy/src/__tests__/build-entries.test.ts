import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';

import { build, type Options } from 'tsup';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Every source module stays its own module in `dist`, so a host's bundler can
 * leave out of a screen's chunk what that screen does not use. A fused build
 * still behaves the same, so nothing else here would go red.
 *
 * The package's real `tsup.config.ts` runs, into a temporary directory and
 * without the declarations; the module list is read from `src/`, so a module
 * the entry glob misses fails too.
 */

const root = process.cwd();
const out = mkdtempSync(join(tmpdir(), 'device-copy-dist-'));

/** Every shipped source module, as a path under `src/`. */
function sourceModules(directory = ''): string[] {
  // The claim is about the real tree; a mocked one would assert only itself.
  // eslint-disable-next-line test-flakiness/no-unmocked-fs
  return readdirSync(join(root, 'src', directory), { withFileTypes: true }).flatMap((entry) => {
    const path = posix.join(directory, entry.name);
    if (entry.name === '__tests__') return [];
    if (entry.isDirectory()) return sourceModules(path);
    return /(?<!\.d|\.test)\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const outputOf = (module: string): string => module.replace(/\.tsx?$/, '.js');

// The file the build just wrote is what is under test.
// eslint-disable-next-line test-flakiness/no-unmocked-fs
const read = (file: string): string => readFileSync(join(out, file), 'utf8');

interface Metafile {
  outputs: Record<string, { inputs: Record<string, unknown> }>;
}

/** Each emitted JavaScript file, with the source files whose code it holds. */
function emitted(): Map<string, string[]> {
  const { outputs } = JSON.parse(read('metafile-esm.json')) as Metafile;
  return new Map(
    Object.entries(outputs)
      .filter(([file]) => file.endsWith('.js'))
      .map(([file, { inputs }]) => [posix.relative(posix.relative(root, out), file), Object.keys(inputs)]),
  );
}

describe('the build emits one module per source file', () => {
  beforeAll(async () => {
    const configPath = join(root, 'tsup.config.ts');
    const { default: config } = (await import(/* @vite-ignore */ configPath)) as { default: Options };
    await build({ ...config, config: false, outDir: out, dts: false, metafile: true, silent: true });
  }, 60_000);

  // The temporary directory this file made for the build.
  // eslint-disable-next-line test-flakiness/no-unmocked-fs
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it('gives every source module its own output file', () => {
    const modules = sourceModules();

    expect(modules).toContain('index.ts');
    expect([...emitted().keys()].sort()).toEqual(modules.map(outputOf).sort());
  });

  it("puts no other module's code in an output file", () => {
    const foreign = [...emitted()].flatMap(([file, inputs]) =>
      inputs.filter((input) => outputOf(input) !== posix.join('src', file)).map((input) => `${file} holds ${input}`),
    );

    expect(foreign).toEqual([]);
  });

  it('keeps the root entry to re-exports', () => {
    const rest = read('index.js')
      .replace(/^\/\/.*$/gm, '')
      .replace(/(?:import|export)\s*(?:\*|\{[^}]*\})\s*(?:from\s*["']\.[^"']*["'])?;/g, '');

    expect(rest.trim()).toBe('');
  });

  it('imports only files it emitted', () => {
    const files = [...emitted().keys()];
    const unresolved = files.flatMap((file) =>
      [...read(file).matchAll(/(?:from|import)\s*["'](\.[^"']*)["']/g)]
        .map((match) => posix.join(dirname(file), match[1] ?? ''))
        .filter((target) => !files.includes(target)),
    );

    expect(unresolved).toEqual([]);
  });
});
