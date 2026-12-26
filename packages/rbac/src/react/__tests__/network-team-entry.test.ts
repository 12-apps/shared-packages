import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, expectTypeOf, it } from 'vitest';

import * as full from '../index';
import * as portable from '../network-team-entry';
import type { NetworkTeamScreenProps, PlanLock } from '../network-team-entry';
import type { StoreChainPlanLock } from '../index';

/**
 * `@12-apps/rbac/react/network-team` (FUT-8315): the network's Equipe screen,
 * Pessoas only, for a host whose screens run on every device. `./react` is
 * web-only (its packaged admin screens are MUI), so a host that mounted
 * `NetworkTeamScreen` from there failed its multi-device gate. The promises:
 * it IS `./react`'s screen and Papéis tab, it exports Pessoas and Papéis and
 * nothing of the store admin screens, and everything it reaches at run time
 * is `react` or an `@12-apps/ui` entry that declares a native build: no MUI,
 * no `sx`, no `@12-apps/forms-core`. A consumer's gate reads this entry's
 * `react-native` condition as the package's word for that, so this file is
 * what keeps the word true.
 */

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files (its sources, package.json, tsup.config.ts, and ui's) and
   never write: the assertion IS about what is on disk, so a mocked filesystem
   would prove nothing. */

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, '../../..');
const entryFile = join(pkgRoot, 'src/react/network-team-entry.ts');
const teamDir = join(pkgRoot, 'src/react/network-team');

/** A whole-statement type import or export, which the compiler erases. */
const TYPE_ONLY = /^\s*(?:import|export)\s+type\s/;
const SPECIFIER = /\bfrom\s+['"]([^'"]+)['"]/;

/** Every module reached at run time from `file`, and every bare specifier it imports by value. */
function valueClosure(file: string, seen = new Set<string>(), bare = new Map<string, string>()) {
  if (seen.has(file)) return { files: seen, bare };
  seen.add(file);
  const text = readFileSync(file, 'utf8');
  // One statement per match: from its keyword to its `from '…'`.
  for (const match of text.matchAll(/^(?:import|export)\b[^;]*?\bfrom\s+['"][^'"]+['"]/gms)) {
    const statement = match[0];
    if (TYPE_ONLY.test(statement)) continue;
    const spec = SPECIFIER.exec(statement)?.[1] ?? '';
    if (!spec.startsWith('.')) {
      bare.set(spec, relative(pkgRoot, file));
      continue;
    }
    const stem = join(dirname(file), spec);
    const next = ['.ts', '.tsx', '/index.ts'].map((ext) => stem + ext).find((p) => existsSync(p));
    if (next) valueClosure(next, seen, bare);
  }
  return { files: seen, bare };
}

/** A file's code without its comments, which name test ids like `<n>`. */
const codeOf = (file: string) =>
  readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

type ExportEntry = Record<string, unknown>;
const readExports = (path: string) =>
  (JSON.parse(readFileSync(path, 'utf8')) as { exports: Record<string, ExportEntry | string> }).exports;

describe('the portable network team entry', () => {
  it('re-exports the very screen, copies and memory port of @12-apps/rbac/react', () => {
    expect(portable.NetworkTeamScreen).toBe(full.NetworkTeamScreen);
    expect(portable.PT_BR_NETWORK_TEAM_COPY).toBe(full.PT_BR_NETWORK_TEAM_COPY);
    expect(portable.EN_US_NETWORK_TEAM_COPY).toBe(full.EN_US_NETWORK_TEAM_COPY);
    expect(portable.createMemoryNetworkTeamPort).toBe(full.createMemoryNetworkTeamPort);
    expect(portable.httpRbacTransport).toBe(full.httpRbacTransport);
    expect(portable.RbacHttpError).toBe(full.RbacHttpError);
  });

  it('re-exports the very Papéis tab, its port and its copies of @12-apps/rbac/react (FUT-8315)', () => {
    expect(portable.useNetworkRolesTab).toBe(full.useNetworkRolesTab);
    expect(portable.createNetworkRolesPort).toBe(full.createNetworkRolesPort);
    expect(portable.PT_BR_NETWORK_ROLES_COPY).toBe(full.PT_BR_NETWORK_ROLES_COPY);
    expect(portable.EN_US_NETWORK_ROLES_COPY).toBe(full.EN_US_NETWORK_ROLES_COPY);
  });

  it('exports the Pessoas path and the Papéis tab, and nothing else', () => {
    expect(Object.keys(portable).sort()).toEqual([
      'EN_US_NETWORK_ROLES_COPY',
      'EN_US_NETWORK_TEAM_COPY',
      'NetworkTeamScreen',
      'PT_BR_NETWORK_ROLES_COPY',
      'PT_BR_NETWORK_TEAM_COPY',
      'RbacHttpError',
      'createMemoryNetworkTeamPort',
      'createNetworkRolesPort',
      'createNetworkTeamPort',
      'httpRbacTransport',
      'useNetworkRolesTab',
    ]);
  });
});

describe('what the portable network team entry reaches at run time', () => {
  const { files, bare } = valueClosure(entryFile);

  it('stays inside network-team/ but for the role form, its labels and words, the refusal alert and the transport, so no web-only module of ./react comes along', () => {
    const outside = [...files].filter((f) => f !== entryFile && !f.startsWith(teamDir + '/'));
    expect(outside.map((f) => relative(pkgRoot, f)).sort()).toEqual([
      'src/react/labels.ts',
      'src/react/refusal-alert.tsx',
      'src/react/role-form-en-US.ts',
      'src/react/role-form-parts.tsx',
      'src/react/role-form-permissions.tsx',
      'src/react/role-form-pt-BR.ts',
      'src/react/role-form.tsx',
      'src/react/transport.ts',
    ]);
  });

  it('reaches the Papéis tab whole: the roles hook, the role panel and the role form (FUT-8315)', () => {
    const roles = [...files].map((f) => relative(pkgRoot, f));
    expect(roles).toEqual(
      expect.arrayContaining([
        'src/react/network-team/use-network-roles-tab.tsx',
        'src/react/network-team/role-panel.tsx',
        'src/react/role-form.tsx',
      ]),
    );
  });

  it('reaches no MUI entry of @12-apps/ui and no @12-apps/forms-core (FUT-8315)', () => {
    const names = [...bare.keys()];
    expect(names.filter((name) => name.startsWith('@12-apps/ui/mui') || name.startsWith('@12-apps/forms-core'))).toEqual([]);
  });

  it('imports react and @12-apps/ui entries with a native build, and nothing else', () => {
    const uiExports = readExports(join(pkgRoot, '../ui/package.json'));
    /**
     * The ui locale packs: plain constants with one build for every device, which
     * is why they carry no `react-native` condition. Pinned below to stay data.
     */
    const localePacks = new Set(['@12-apps/ui/pt-BR', '@12-apps/ui/en-US']);
    const refused = [...bare].filter(([name]) => {
      if (name === 'react') return false;
      if (localePacks.has(name)) return false;
      if (!name.startsWith('@12-apps/ui/')) return true;
      const entry = uiExports[`./${name.slice('@12-apps/ui/'.length)}`];
      return typeof entry !== 'object' || !('react-native' in entry);
    });
    expect(refused.map(([name, from]) => `${name} (from ${from})`)).toEqual([]);
  });

  it('renders through @12-apps/ui only: no sx, style or className, and no raw element, in any file it reaches', () => {
    // A raw element opens right after a non-identifier (`useState<string>` is a generic, `<div` is not).
    const RAW_ELEMENT = /(?<![\w.])<([a-z][\w-]*)(?=[\s>/])/g;
    const STYLE_PROP = /\s(sx|style|className)=/g;
    const found = [...files]
      .filter((f) => f.endsWith('.tsx'))
      .flatMap((f) => {
        const where = relative(pkgRoot, f);
        return [
          ...[...codeOf(f).matchAll(RAW_ELEMENT)].map((m) => `<${m[1]}> in ${where}`),
          ...[...codeOf(f).matchAll(STYLE_PROP)].map((m) => `${m[1]}= in ${where}`),
        ];
      });
    expect(found).toEqual([]);
  });

  it('takes from a ui locale pack only data: the packs import nothing by value', () => {
    for (const pack of ['pt-BR', 'en-US']) {
      const { bare: packBare } = valueClosure(join(pkgRoot, `../ui/src/${pack}.ts`));
      expect([...packBare.keys()], pack).toEqual([]);
    }
  });
});

describe('the network team entry in the package', () => {
  it('declares a react-native condition, first, naming the same build as default', () => {
    const entry = readExports(join(pkgRoot, 'package.json'))['./react/network-team'];
    expect(typeof entry).toBe('object');
    const conditions = entry as ExportEntry;
    expect(Object.keys(conditions)[0]).toBe('react-native');
    expect(conditions['react-native']).toEqual({ types: conditions.types, default: conditions.default });
    expect(conditions.default).toBe('./dist/react/network-team.js');
  });

  it('is built: tsup names the entry the exports map points at', () => {
    const tsup = readFileSync(join(pkgRoot, 'tsup.config.ts'), 'utf8');
    expect(tsup).toContain("'react/network-team': 'src/react/network-team-entry.ts'");
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */

describe('@12-apps/rbac/react/network-team: the plan lock type (FUT-8315)', () => {
  it("names the type of the screen's planLock, the store chain's same PlanLock", () => {
    // A host builds the lock it hands the screen from this entry, as it builds the store chain's.
    expectTypeOf<NonNullable<NetworkTeamScreenProps['planLock']>>().toEqualTypeOf<PlanLock>();
    expectTypeOf<PlanLock<string>>().toEqualTypeOf<StoreChainPlanLock<string>>();
  });
});
