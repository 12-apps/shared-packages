/**
 * WHAT A COMPONENT OF THE FIRST SCREEN LOADS WITH IT (FUT-9367). A module goes whole into one chunk, so a component
 * that imports a whole word pack, or the colour sets of the charts and the map, brings every family of them to a
 * host's entry. Read from the source: each module reached by a static import that is not of types alone.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..');
const IMPORTS = /(?:^|\n)(?:import|export)\s+(?!type\b)(?:[^;'"]*?from\s+)?['"](\.[^'"]+)['"]/g;

const fileOf = (path: string): string | undefined =>
  // eslint-disable-next-line test-flakiness/no-unmocked-fs -- the package's own source is what is checked, and no test writes it.
  [`${path}.ts`, `${path}.tsx`, join(path, 'index.ts'), path].find((file) => /\.tsx?$/.test(file) && existsSync(file));

const loadedBy = (file: string, seen = new Set<string>()): Set<string> => {
  if (seen.has(file)) return seen;
  seen.add(file);
  // eslint-disable-next-line test-flakiness/no-unmocked-fs -- as above.
  for (const [, from = ''] of readFileSync(file, 'utf8').matchAll(IMPORTS)) {
    const next = fileOf(join(dirname(file), from));
    if (next) loadedBy(next, seen);
  }
  return seen;
};

const FIRST_SCREEN = [
  'components/navigation/AppHeader/AppHeader.tsx',
  'components/data-display/Avatar/Avatar.tsx',
  'components/data-display/LazyImage/LazyImage.tsx',
  'components/form/Button/Button.tsx',
  'components/form/Input/Input.tsx',
  'components/typography/Text/Text.tsx',
];
const HEAVY = ['en-US.labels.ts', 'pt-BR.labels.ts', 'en-US.data-display.ts', 'pt-BR.data-display.ts', 'locales.ts', 'tokens/ink.core.ts', 'tokens/ui-ink.ts'];

const reached = (entry: string): string[] => [...loadedBy(join(SRC, entry))].map((file) => relative(SRC, file));

describe('a component of the first screen', () => {
  it.each(FIRST_SCREEN)('%s loads no whole word pack and no colour set of another component', (entry) => {
    const files = reached(entry);
    expect(files.length).toBeGreaterThan(3);
    expect(files.filter((file) => HEAVY.includes(file))).toEqual([]);
  });

  it.each(['components/form/Checkbox/Checkbox.tsx', 'social-login-button/social-login-button.tsx'])(
    '%s loads its own colour set and no other: two lazy screens share it, so a host puts what it loads in the entry',
    (component) => {
      const files = reached(component);
      expect(files.length).toBeGreaterThan(3);
      expect(files.filter((file) => ['tokens/ink.core.ts', 'tokens/ui-ink.ts'].includes(file))).toEqual([]);
    },
  );

  it('and the walk does find those files from where they are used', () => {
    expect(reached('locales.ts')).toEqual(expect.arrayContaining(['en-US.labels.ts', 'pt-BR.labels.ts']));
    expect(reached('components/data-display/Chart/Chart.tsx')).toEqual(expect.arrayContaining(['tokens/ink.core.ts', 'tokens/ui-ink.ts']));
  });
});

describe('a page that solves its palette', () => {
  const SOLVER = 'tokens/brand-palette.core.ts';

  it('loads no theme builder with the solver: other screens share it, so a host puts it in the entry whole', () => {
    const files = reached(SOLVER);
    expect(files).not.toContain('tokens/theme.ts');
    expect(files).toEqual(expect.arrayContaining(['tokens/brand-palette.roles.ts', 'tokens/default-brand.ts']));
  });

  it('loads no list of pairs and nothing that measures them with the colours alone', () => {
    expect(reached(SOLVER)).not.toContain('tokens/brand-palette.check.ts');
    expect(reached('tokens/brand-palette.whole.ts')).toEqual(expect.arrayContaining([SOLVER, 'tokens/brand-palette.check.ts']));
  });

  it('and the public entry still brings the lint, which builds a theme', () => {
    expect(reached('tokens/brand-palette.ts')).toEqual(expect.arrayContaining([SOLVER, 'tokens/brand-palette.definition.ts', 'tokens/theme.ts']));
  });
});
