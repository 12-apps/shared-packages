import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { rbacWebManifest as deviceManifest } from '../../manifest/device';
import { rbacWebManifest } from '../../manifest/web';
import * as device from '../device';
import * as web from '../index';

/**
 * What `./react` and `./manifest/web` give a React Native app: every name of
 * the web entries, and no router, no web component library and no browser
 * global behind any of them.
 */

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, '../../..');

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed sources and never write: the assertion IS about what is on disk. */

const TYPE_ONLY = /^\s*(?:import|export)\s+type\s/;
const FROM = /\bfrom\s+['"]([^'"]+)['"]/;

/** Every module reached at run time from `file`, and every package it imports by value. */
function valueClosure(file: string, seen = new Set<string>(), bare = new Set<string>()) {
  if (seen.has(file)) return { files: seen, bare };
  seen.add(file);
  const text = readFileSync(file, 'utf8');
  for (const [statement] of text.matchAll(/^(?:import|export)\b[^;]*?\bfrom\s+['"][^'"]+['"]/gms)) {
    if (TYPE_ONLY.test(statement)) continue;
    const spec = FROM.exec(statement)?.[1] ?? '';
    if (!spec.startsWith('.')) {
      bare.add(spec);
      continue;
    }
    const stem = join(dirname(file), spec);
    const next = ['.ts', '.tsx', '/index.ts'].map((end) => stem + end).find((path) => existsSync(path));
    expect(next, `${spec} of ${relative(pkgRoot, file)}`).toBeDefined();
    valueClosure(next as string, seen, bare);
  }
  return { files: seen, bare };
}

const named = (path: string): string => relative(pkgRoot, path);

describe('the names a device gets', () => {
  it('are the web entry of the screens, one for one', () => {
    expect(Object.keys(device).sort()).toEqual(Object.keys(web).sort());
  });

  it('are the web manifest, with the same areas and a factory of its own', () => {
    expect(deviceManifest.areas).toBe(rbacWebManifest.areas);
    expect(deviceManifest.name).toBe(rbacWebManifest.name);
    expect(deviceManifest.surface.create).toBe(device.createWebRbac);
  });
});

describe.each(['src/react/device.ts', 'src/manifest/device.ts'])('what %s reaches at run time', (entry) => {
  const { files, bare } = valueClosure(join(pkgRoot, entry));

  it('reaches the screens', () => {
    expect([...files].map(named)).toContain('src/react/team-screen.tsx');
  });

  it('reaches no web entry', () => {
    const webOnly = ['index.ts', 'create-web-rbac.tsx', 'member-screen.tsx', 'member-profile.tsx'];
    expect([...files].map(named).filter((path) => webOnly.some((name) => path === `src/react/${name}`))).toEqual([]);
  });

  it('imports no router and no web component library', () => {
    expect([...bare].filter((spec) => /^(?:react-router|@mui\/|@emotion\/|react-dom)/.test(spec))).toEqual([]);
  });

  it('names the browser page in one place only, which asks first whether there is one', () => {
    const code = (path: string): string => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    const inPage = [...files].filter((path) => /\b(?:document|window|localStorage|sessionStorage)\s*[.[]/.test(code(path)));
    expect(inPage.map(named)).toEqual(['src/react/store-chain/use-store-team.tsx']);
    expect(code(inPage[0] as string)).toMatch(/if \(typeof document === 'undefined'\) return;\s+const active = document\.activeElement;/);
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
