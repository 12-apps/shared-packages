/**
 * The wiring-compliance suite: the manifests are plain `satisfies`-checked
 * values with the contract as a type-only devDependency, so the producer
 * factories' runtime assertions run HERE.
 */

import { describe, expect, it } from 'vitest';
import {
  assertDbMirror,
  assertEnvMirror,
  assertExportsMirror,
  defineManifest,
  defineWebManifest,
} from '@12-apps/wiring/producer';
import type { PackageManifest } from '@12-apps/wiring';

import packageJson from '../../../package.json';
import type { IntegrationDiagnosticsClient } from '../../client';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES } from '../../pt-BR';
import { integrationLogUiManifest } from '../index';
import { integrationLogUiWebManifest } from '../web';

/** The manifest as an adopter's type sees it, where an absent key reads as undefined. */
function declared(): PackageManifest {
  return integrationLogUiManifest;
}

function port(): IntegrationDiagnosticsClient {
  return {} as IntegrationDiagnosticsClient;
}

describe('the integration-log-ui manifest', () => {
  it('passes the producer assertions', () => {
    expect(defineManifest(integrationLogUiManifest)).toBe(integrationLogUiManifest);
    expect(defineWebManifest(integrationLogUiManifest, integrationLogUiWebManifest)).toBe(integrationLogUiWebManifest);
  });

  it('declares the surface only, in the sibling\'s namespace', () => {
    expect(integrationLogUiManifest.web).toEqual(['surface']);
    expect(integrationLogUiManifest.observability).toEqual({ namespace: 'integration-log' });
  });

  it('suggests no nav area: the screen is platform-only, and no store back office mounts it', () => {
    expect('areas' in integrationLogUiWebManifest).toBe(false);
    expect(declared().server).toBeUndefined();
    expect(declared().permissions).toBeUndefined();
    expect(declared().db).toBeUndefined();
  });

  it('mirrors the (absent) db and env declarations and the manifest subpaths into package.json', () => {
    assertDbMirror(integrationLogUiManifest, packageJson);
    assertEnvMirror(integrationLogUiManifest, packageJson);
    assertExportsMirror(integrationLogUiManifest, packageJson);
  });
});

describe('the bound surface', () => {
  it('binds the host\'s ONE client into the screen and leaves the words a per-render prop', () => {
    const client = port();
    const surface = integrationLogUiWebManifest.surface.create({ client });

    const element = surface.diagnostics({ messages: PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES });

    expect(element.props.client).toBe(client);
    expect(element.props.messages).toBe(PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES);
  });
});
