/**
 * `@12-apps/health` from its packed tarball, mounted by this host at `/api`
 * (FUT-6335): a probe with no session reads the build and the database's
 * health through the real Hono app.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createHarnessBackend, type HarnessBackend } from '../src/app';
import { HARNESS_VERSION } from '../src/health-host';

let backend: HarnessBackend;

beforeAll(async () => {
  backend = await createHarnessBackend();
}, 120_000);

afterAll(async () => {
  await backend.close();
});

describe('the health package, mounted at /api', () => {
  it('answers GET /api/health 200 with the PGlite check passing', async () => {
    const response = await backend.app.request('/api/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'ok', checks: { db: { status: 'ok' } } });
  });

  it('answers GET /api/version with the build this host configured', async () => {
    const response = await backend.app.request('/api/version');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(HARNESS_VERSION);
  });
});
