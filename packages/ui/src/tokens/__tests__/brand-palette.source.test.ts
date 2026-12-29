import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const TOKENS = join(__dirname, '..');
// eslint-disable-next-line test-flakiness/no-unmocked-fs -- the package's own source is what is checked, and no test writes it.
const read = (file: string): string => readFileSync(join(TOKENS, file), 'utf8');
/** The code of a module, without its comments. */
const codeOf = (file: string): string => read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');

// eslint-disable-next-line test-flakiness/no-unmocked-fs -- as above.
const modules = (): string[] => readdirSync(TOKENS).filter((file) => file.startsWith('brand-palette') && file.endsWith('.ts'));

describe('the source of the solver (FUT-9367)', () => {
  it.each(modules())('%s writes no colour', (file) => {
    expect(codeOf(file).match(/['"`]#[0-9a-f]{3,8}['"`]|\brgba?\(\s*\d/gi)).toBeNull();
  });

  it('keeps every number a ratio is held at in one file', () => {
    // `math` is left out: its numbers are the colour space's own (the exponents and the gamma of sRGB and OKLCH).
    const others = modules().filter((file) => !['brand-palette.constants.ts', 'brand-palette.math.ts'].includes(file));
    expect(others.length).toBeGreaterThan(4);
    for (const file of others) expect([file, codeOf(file).match(/(?<![\w.{]|length === )(?:3|4\.5|7|1\.4|0\.1|0\.05|1\.1[37]|1\.055|1\.07)(?![\w.])/g)]).toEqual([file, null]);
  });
});

/** Every module `entry` loads, by a static import that is not of types alone. */
const loadedBy = (entry: string, seen = new Set<string>()): Set<string> => {
  if (seen.has(entry)) return seen;
  seen.add(entry);
  for (const [, , from = ''] of codeOf(entry).matchAll(/(?:^|\n)(?:import|export)\s+(?!type\b)([^;]*?from\s+)?'\.\/([\w.-]+)'/g)) loadedBy(`${from}.ts`, seen);
  return seen;
};

describe('a host that solves no palette', () => {
  it('loads no solver with its theme', () => {
    const loaded = [...loadedBy('theme.ts')];
    expect(loaded).toContain('brand-role.ts');
    expect(loaded.filter((file) => file.startsWith('brand-palette'))).toEqual([]);
    expect([...loadedBy('brand-palette.ts')]).toContain('brand-palette.ground.ts');
  });
});
