import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

import packageJson from '../../package.json';
import * as inherit from '../inherit';
import * as root from '../index';

/**
 * The published ways in: `@12-apps/tenant/inherit` as the exports map names
 * it, and the root entry's re-export of the same surface. Deleting the
 * exports line or the root block turns this red.
 */
const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const RUNTIME = [
  'TENANT_INHERITANCE_PORT_METHODS',
  'TenantInheritanceError',
  'applyChange',
  'createTenantInheritance',
  'isOffered',
  'placesAboveOffered',
  'previewChange',
  'resolveItem',
  'resolveSwitches',
  'sameValue',
  'validateInheritance',
  'validateInheritancePort',
] as const;

describe('the inherit entry points', () => {
  it('`./inherit` is in the exports map and loads the inheritance surface', async () => {
    const target = (packageJson.exports as unknown as Record<string, string>)['./inherit'];
    expect(target).toBe('./src/inherit/index.ts');
    const loaded = (await import(pathToFileURL(join(PACKAGE_ROOT, target as string)).href)) as Record<string, unknown>;
    for (const name of RUNTIME) expect(loaded[name], name).toBe((inherit as Record<string, unknown>)[name]);
    expect(Object.keys(loaded).sort()).toEqual([...RUNTIME].sort());
  });

  it('the root entry re-exports every runtime member of `./inherit`, the same objects', () => {
    for (const name of RUNTIME) expect((root as Record<string, unknown>)[name], name).toBe((inherit as Record<string, unknown>)[name]);
  });
});
