// @vitest-environment jsdom
/**
 * What the device's own files give (FUT-9323): the web manifest builds the
 * device's network screen, and the two values only a browser has are empty.
 */
import { expect, it } from 'vitest';

import { titled } from '../domains/react/platform.native';
import { tenantWebManifest } from '../manifest/web.native';
import { FOCUS_TARGET } from '../network/overview/platform.native';
import { createWebTenantNetwork } from '../network/react.native';

it("builds the device's network screen from the web manifest", () => {
  expect(tenantWebManifest).toEqual({ name: '@12-apps/tenant', surface: { create: createWebTenantNetwork } });
});

it('gives a device no hover title and no focus target', () => {
  expect(titled('tok-123')).toEqual({});
  expect(FOCUS_TARGET).toEqual({});
});
