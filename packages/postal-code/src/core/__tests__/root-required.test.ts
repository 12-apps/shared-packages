import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as root from '../../index';
import * as react from '../../react';

const RULE = ['noPostalCodeTicked', 'postalCodeRequiredMet', 'postalCodeRequiredProblem', 'tickNoPostalCode', 'withoutDoubtedPostalCode'] as const;

describe('the required rule from the renderer-free root entry', () => {
  it('exports the same rule functions as ./react', () => {
    for (const name of RULE) {
      expect(typeof root[name]).toBe('function');
      expect(root[name]).toBe(react[name]);
    }
  });

  it('keeps the rule module free of React and @12-apps/ui, so a host core can import it', () => {
    const source = readFileSync(fileURLToPath(new URL('../../react/required.ts', import.meta.url)), 'utf8');
    const imports = [...source.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1] ?? '');
    expect(imports.filter((spec) => /^react|@12-apps\/ui|\.tsx?$|-block|-field/.test(spec))).toEqual([]);
  });
});
