import { describe, expect, it } from 'vitest';
import * as root from '../../index';
import * as react from '../../react';

const RULE = ['noPostalCodeTicked', 'postalCodeRequiredMet', 'postalCodeRequiredProblem', 'tickNoPostalCode', 'withoutDoubtedPostalCode'] as const;

/** The `?raw` glob helper Vite injects; declared locally to avoid `any`. */
interface RawGlob {
  glob(pattern: string, options: { query: '?raw'; import: 'default'; eager: true }): Record<string, string>;
}

/**
 * The checked-in bytes of the rule module, inlined by Vite at transform time:
 * reading the real source is the assertion, so nothing is read from disk while
 * the test runs and there is no filesystem call to mock.
 */
// eslint-disable-next-line test-flakiness/no-unmocked-fs -- not a filesystem call: `import.meta.glob` is erased by Vite at transform time and the contents are inlined. The rule matches the identifier `glob`.
const RULE_SOURCE = (import.meta as unknown as RawGlob).glob('../../react/required.ts', { query: '?raw', import: 'default', eager: true });

describe('the required rule from the renderer-free root entry', () => {
  it('exports the same rule functions as ./react', () => {
    for (const name of RULE) {
      expect(typeof root[name]).toBe('function');
      expect(root[name]).toBe(react[name]);
    }
  });

  it('keeps the rule module free of React and @12-apps/ui, so a host core can import it', () => {
    const sources = Object.values(RULE_SOURCE);
    expect(sources).toHaveLength(1);
    const imports = sources.flatMap((source) => [...source.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1] ?? ''));
    expect(imports.length).toBeGreaterThan(0);
    expect(imports.filter((spec) => /^react|@12-apps\/ui|\.tsx?$|-block|-field/.test(spec))).toEqual([]);
  });
});
