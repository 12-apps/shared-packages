// @vitest-environment jsdom
/**
 * `./react/storefront`: one component, the field with its fill and status
 * built in, configured by props; and a module graph that holds the field and
 * nothing a staff screen or a server needs.
 */
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { render, screen, waitFor } from '@testing-library/react';
import { useState, type JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';

import * as storefront from '../storefront';
import type { PostalCodeAddress } from '../types';
import { EMPTY, PREFIX, WORDS, fromAnswers, type, value } from './harness';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ENTRY = resolve(SRC, 'react/storefront.tsx');

/** The modules the storefront entry may load, relative to `src`. */
const ALLOWED = [
  'core/types.ts',
  'countries/br/format.ts',
  'countries/formats.ts',
  'react/config.ts',
  'react/fill.ts',
  'react/postal-code-field.tsx',
  'react/storefront.tsx',
  'react/types.ts',
  'react/use-fill.ts',
  'react/use-lookup.ts',
];

/** The package-external modules it may load. */
const ALLOWED_EXTERNAL = ['@12-apps/forms-core', '@12-apps/ui/form/Form', '@12-apps/ui/form/Input/outlined', 'react'];

const IMPORT = /^\s*(?:import|export)\s+(type\s+)?[^'"]*?from\s+'([^']+)'/gm;

/* eslint-disable test-flakiness/no-unmocked-fs -- the test reads the real source files on purpose: it walks the storefront entry's import graph, which a mocked file system could not show. */
/** Every module reachable from `entry`, following type imports too (the declaration build does). */
function graph(entry: string): { readonly local: string[]; readonly external: string[] } {
  const seen = new Set<string>();
  const external = new Set<string>();
  const walk = (file: string): void => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const match of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const spec = match[2]!;
      if (!spec.startsWith('.')) {
        external.add(spec);
        continue;
      }
      const base = resolve(dirname(file), spec);
      const candidates = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`];
      const found = candidates.find((candidate) => {
        try {
          readFileSync(candidate);
          return true;
        } catch {
          return false;
        }
      });
      if (!found) throw new Error(`unresolved import ${spec} in ${file}`);
      walk(found);
    }
  };
  walk(entry);
  return { local: [...seen].map((file) => relative(SRC, file)).sort(), external: [...external].sort() };
}

describe('the storefront entry', () => {
  it('exports exactly one component, PostalCodeField', () => {
    expect(Object.keys(storefront)).toEqual(['PostalCodeField']);
  });

  it('loads the field and nothing else: no surface factory, no wiring, no provider', () => {
    const { local, external } = graph(ENTRY);

    expect(local).toEqual(ALLOWED);
    expect(external).toEqual(ALLOWED_EXTERNAL);
  });

  it('fills the address and reports the status, configured by props', async () => {
    function Shop(): JSX.Element {
      const [address, setAddress] = useState<PostalCodeAddress>(EMPTY);
      return (
        <>
          <storefront.PostalCodeField
            country="BR"
            lookup={fromAnswers}
            words={WORDS}
            testIdPrefix={PREFIX}
            debounceMs={0}
            address={address}
            onAddressChange={(patch) => setAddress((current) => ({ ...current, ...patch }))}
          />
          <input data-testid={`${PREFIX}-street`} readOnly value={address.street} />
          <input data-testid={`${PREFIX}-number`} readOnly value={address.number} />
        </>
      );
    }
    render(<Shop />);

    type('postal-code', '01310100');

    await waitFor(() => expect(value('street')).toBe('Avenida Paulista'));
    expect(screen.getByTestId(`${PREFIX}-postal-code-found`).textContent).toBe(WORDS.found);
  });

  it('renders the input as before when no name is given: postalCode, <prefix>-postal-code', () => {
    render(
      <storefront.PostalCodeField
        country="BR"
        lookup={fromAnswers}
        words={WORDS}
        testIdPrefix={PREFIX}
        address={EMPTY}
        onAddressChange={() => undefined}
      />,
    );
    const input = screen.getByTestId(`${PREFIX}-postal-code`);

    expect(input.getAttribute('name')).toBe('postalCode');
    expect(input.id).toBe(`${PREFIX}-postal-code`);
    expect(input.getAttribute('autocomplete')).toBe('postal-code');
    expect(input.hasAttribute('data-lpignore')).toBe(false);
  });

  it('passes a given name to the input', () => {
    render(
      <storefront.PostalCodeField
        country="BR"
        lookup={fromAnswers}
        words={WORDS}
        testIdPrefix={PREFIX}
        name="third-party-a"
        address={EMPTY}
        onAddressChange={() => undefined}
      />,
    );

    expect(screen.getByTestId(`${PREFIX}-postal-code`).getAttribute('name')).toBe('third-party-a');
  });

  it('refuses an incomplete configuration', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(() =>
        render(
          <storefront.PostalCodeField
            country="BR"
            lookup={fromAnswers}
            words={{ ...WORDS, label: '' }}
            testIdPrefix={PREFIX}
            address={EMPTY}
            onAddressChange={() => undefined}
          />,
        ),
      ).toThrow(/config\.words\.label is required/);
    } finally {
      quiet.mockRestore();
    }
  });
});
