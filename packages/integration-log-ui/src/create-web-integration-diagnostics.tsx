/**
 * The diagnostics screen as ONE bound surface: the `createWeb*` convention.
 *
 * The host binds its client once (one per scope); the words stay a per-render
 * prop, because they follow the READER's locale, which a host resolves per
 * render. Binding them here would freeze the screen in the language in effect
 * when the host built the surface.
 */
import type { JSX } from 'react';

import type { IntegrationDiagnosticsClient } from './client';
import { IntegrationDiagnosticsScreen, type IntegrationDiagnosticsScreenProps } from './diagnostics-screen';

/** What a host binds ONCE: the port. */
export interface IntegrationDiagnosticsWebConfig {
  /** The host's reader over its own API, auth and scope. This surface never builds one. */
  client: IntegrationDiagnosticsClient;
}

/** The screen's remaining props once the port is bound. */
export type BoundIntegrationDiagnosticsProps = Omit<IntegrationDiagnosticsScreenProps, 'client'>;

/** The bound surface. Members are component TYPES: a host must hold the object across renders. */
export interface IntegrationDiagnosticsSurface {
  /** Failures, every attempt of a group beside them, and the timeline per correlation id. */
  diagnostics: (props: BoundIntegrationDiagnosticsProps) => JSX.Element;
}

/** Build the diagnostics surface for a host. */
export function createWebIntegrationDiagnostics(
  config: IntegrationDiagnosticsWebConfig,
): IntegrationDiagnosticsSurface {
  const { client } = config;
  return {
    diagnostics: (props) => <IntegrationDiagnosticsScreen {...props} client={client} />,
  };
}
