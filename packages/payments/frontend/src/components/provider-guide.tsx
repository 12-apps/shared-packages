'use client';

import type { MaskedProviderConfig, ProviderDescriptor, ProviderSetupGuide } from '@12-apps/payments-backend';

import type { PaymentsSettingsClient } from '../client';
import type { ActivePanelProps } from './ProviderPanel';
import {
  progressKeyOf,
  useSetupConfirmation,
  useSetupGuide,
  type PaymentsSettingsErrorReporter,
  type SetupGuideState,
} from './settings-state';
import { SetupGuideSection } from './SetupGuideSection';

/**
 * The open provider's walkthrough and the owner's confirmation of it — the two
 * reads the settings mount takes about the guide, side by side.
 */
export function useProviderGuide(
  client: PaymentsSettingsClient,
  active: ProviderDescriptor | null,
  activeConfig: MaskedProviderConfig | null,
  onError: PaymentsSettingsErrorReporter | undefined,
) {
  const setup = useSetupGuide(client, active?.name ?? null, progressKeyOf(activeConfig), onError);
  const ack = useSetupConfirmation(client, active, activeConfig);
  return { ...setup, ack };
}

/**
 * The walkthrough for the connection path the panel currently has open.
 *
 * A provider that accepts both a grant and pasted keys ships one guide with a
 * `credentialsPath` variant; everything else ships one guide, and both paths
 * get it. Only the SECTIONS are swapped — the variant mirrors the base's stage
 * count and confirmable index, which is what lets `blocked`/`hidden` at the mount stay
 * computed from the base guide alone.
 */
function guideForPath(
  guide: ProviderSetupGuide | null,
  path: 'oauth' | 'credentials',
): ProviderSetupGuide | null {
  if (!guide || path === 'oauth') return guide;
  return guide.credentialsPath ? { ...guide.credentialsPath } : guide;
}

/**
 * The walkthrough slot the panel renders, per the connection path it has open.
 *
 * Extracted for the size gate, and it reads better apart anyway: the mount
 * (`PaymentProviderSettings`) is about resolving WHICH provider is open, and
 * this is about what its walkthrough shows once one is.
 */
export function guideSlot(
  guide: ProviderSetupGuide | null,
  ack: { confirmed: boolean; confirm: () => void; withdraw: () => void },
  unavailable: SetupGuideState['unavailable'],
) {
  return ({ path, ...slots }: Parameters<NonNullable<ActivePanelProps['guide']>>[0]) => (
    <SetupGuideSection
      // Which walkthrough, per the path the panel has open. Only the SECTIONS
      // differ; `blocked`/`hidden` at the call site stay computed from the base
      // guide, which `credentialsPath` is required to mirror.
      guide={guideForPath(guide, path)}
      confirmed={ack.confirmed}
      onConfirm={ack.confirm}
      onReopen={ack.withdraw}
      unavailable={unavailable}
      {...slots}
    />
  );
}
