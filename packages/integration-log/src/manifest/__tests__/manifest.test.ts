/**
 * The wiring-compliance suite. The manifest is a plain `satisfies`-checked
 * value with the contract as a type-only devDependency, so the producer
 * factory's runtime assertions run HERE.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { assertDbMirror, assertEnvMirror, assertExportsMirror, defineManifest } from '@12-apps/wiring/producer';
import { describe, expect, it } from 'vitest';

import packageJson from '../../../package.json';
import { integrationLogManifest } from '../index';

const PACKAGE_DIR = resolve(import.meta.dirname, '../../..');

describe('the shared manifest', () => {
  it('passes the producer assertions', () => {
    expect(defineManifest(integrationLogManifest)).toBe(integrationLogManifest);
  });

  it('declares the identity and the Prisma contribution only', () => {
    expect(integrationLogManifest.name).toBe('@12-apps/integration-log');
    expect(integrationLogManifest.contract).toBe(1);
    expect(integrationLogManifest.db).toEqual({
      partial: 'prisma/integration-log.prisma',
      migrations: 'prisma/migrations',
    });
    for (const absent of ['server', 'web', 'permissions', 'notifications', 'mcp', 'e2e', 'env']) {
      expect(integrationLogManifest).not.toHaveProperty(absent);
    }
  });

  it('points at files that ship, and mirrors db into package.json', () => {
    // eslint-disable-next-line test-flakiness/no-unmocked-fs -- the point: the package's own shipped partial must exist
    expect(existsSync(resolve(PACKAGE_DIR, integrationLogManifest.db.partial))).toBe(true);
    // eslint-disable-next-line test-flakiness/no-unmocked-fs -- the point: the package's own migrations folder must exist
    expect(existsSync(resolve(PACKAGE_DIR, integrationLogManifest.db.migrations))).toBe(true);
    expect(packageJson.files).toContain('prisma');
    expect(() => assertDbMirror(integrationLogManifest, packageJson)).not.toThrow();
    expect(() => assertEnvMirror(integrationLogManifest, packageJson)).not.toThrow();
    expect(() => assertExportsMirror(integrationLogManifest, packageJson)).not.toThrow();
  });
});
