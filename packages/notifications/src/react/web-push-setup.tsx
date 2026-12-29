/**
 * The per-BROWSER Web Push enable step, which sits above the preference matrix
 * because a preference alone cannot reach a device that never subscribed.
 */
import { useEffect, useState, type JSX } from 'react';

import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';

import type { NotificationMessages } from '../messages';

import type { NotificationsApiClient } from './api';
import { hasPage } from './page';
import { enableWebPush, getExistingPushSubscription, pushSupported } from './web-push-client';

/** What a device says of the reader's alerts permission. */
export type DevicePushPermission = 'granted' | 'denied' | 'undetermined';

/** The panel's copy for a host whose platform blocks browser-level push. */
export interface WebPushPlatformHint {
  title: string;
  body: string;
}

export interface WebPushSetupConfig {
  /**
   * The host's service-worker path. Path-routed SPAs each control their own
   * scope, and the file itself is the host's.
   */
  swPath?: string;
  /**
   * Whether THIS platform must be installed to the home screen before a
   * subscription can exist at all.
   *
   * iOS is the case: Safari has no browser-level Web Push, so "Ativar" there
   * asks no permission, creates no subscription, and fails with nothing a user
   * could act on. The check is a config seam rather than a dependency because
   * "is this an installable iOS browser" is a question a host's PWA layer
   * already answers (the origin passes
   * `() => isIosInstallable() && !isStandalone()` from `@12-apps/pwa`).
   */
  needsInstallFirst?: () => boolean;
  /** What to say instead of the button when the check above is true. */
  installHint?: WebPushPlatformHint;
  /**
   * The device's own push permission, for a host with no browser push: a
   * React Native app, whose notifications module is the host's to choose.
   *
   * Called with `ask: false` when the card mounts, which must only READ the
   * state, and with `ask: true` when the reader presses the button, which may
   * prompt. Register the device's push token with your own server before
   * answering `granted`: this package sends to browsers only.
   *
   * Never called where the browser has Web Push. On a device without it, the
   * card is not drawn.
   */
  devicePermission?: (request: { ask: boolean }) => Promise<DevicePushPermission>;
}

const CARD = { p: 2, bordered: true, radius: '2x' } as const;

function InstallFirstHint({ hint }: { hint: WebPushPlatformHint }): JSX.Element {
  return (
    <Box {...CARD} direction="column" data-testid="web-push-install-hint">
      <Text variant="body" size="sm" weight="semibold">
        {hint.title}
      </Text>
      <Text variant="caption" size="xs" color="secondary">
        {hint.body}
      </Text>
    </Box>
  );
}

type SetupState = 'idle' | 'checking' | 'on' | 'busy' | 'failed' | 'denied';

type DevicePermission = NonNullable<WebPushSetupConfig['devicePermission']>;

const DEVICE_STATE = { granted: 'on', denied: 'denied', undetermined: 'idle' } as const;

/** A device has no browser push to offer: with nothing from the host, a button there could only fail. */
function canOffer(permission: DevicePermission | null): boolean {
  return hasPage() || permission !== null;
}

/** The device's answer as this card's state; a refusal to answer fails only what was asked for. */
async function deviceState(permission: DevicePermission, ask: boolean): Promise<SetupState> {
  try {
    return DEVICE_STATE[await permission({ ask })];
  } catch {
    return ask ? 'failed' : 'idle';
  }
}

/**
 * "Is this browser receiving alerts?" — asked of the browser AND of the server.
 *
 * The browser alone is not enough, and answering from it alone is how a real
 * person is silenced while being told they are fine. Two users share a counter
 * PC: Ana enables push, then Otávio signs in on the same browser and enables it
 * too. `PushManager` hands out the SAME endpoint for the same browser profile,
 * so the POST re-owns the row and Ana's is gone. Ana signs back in, her browser
 * still holds the subscription object, and a browser-only check renders "Este
 * navegador está recebendo alertas." with no button to fix it — forever. The
 * 404/410 prune reaches the same state from the other direction.
 *
 * So the server is asked whether it still has THIS endpoint under THIS user. A
 * `false` (or an unreachable server) shows *Ativar* again, and one click
 * re-registers the row — which is the same request the happy path makes, so the
 * recovery costs nothing to maintain.
 */
async function resolveState(
  api: NotificationsApiClient,
  devicePermission: DevicePermission | null,
): Promise<SetupState> {
  if (devicePermission) return deviceState(devicePermission, false);
  const subscription = await getExistingPushSubscription();
  if (!subscription) return 'idle';
  const registration = await api
    .getPushRegistration({ endpoint: subscription.endpoint })
    .catch(() => null);
  return registration?.registered ? 'on' : 'idle';
}

function statusText(state: SetupState, messages: NotificationMessages): string {
  if (state === 'on') return messages.devicePushOn;
  if (state === 'denied') return messages.devicePushDenied;
  if (state === 'failed') return messages.devicePushFailed;
  return messages.devicePushIdle;
}

export function WebPushDeviceSetup({
  available,
  api,
  messages,
  config,
}: {
  available: boolean;
  api: NotificationsApiClient;
  messages: NotificationMessages;
  config: WebPushSetupConfig;
}): JSX.Element | null {
  const [state, setState] = useState<SetupState>('checking');
  // Read once, at mount: neither can change without a new document.
  const [needsInstall] = useState(() => config.needsInstallFirst?.() ?? false);

  const devicePermission = pushSupported() ? null : (config.devicePermission ?? null);

  useEffect(() => {
    let cancelled = false;
    void resolveState(api, devicePermission).then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, [api, devicePermission]);

  if (!available || !canOffer(devicePermission)) return null;
  if (needsInstall && config.installHint) return <InstallFirstHint hint={config.installHint} />;

  const enable = async (): Promise<void> => {
    setState('busy');
    if (devicePermission) {
      setState(await deviceState(devicePermission, true));
      return;
    }
    const result = await enableWebPush(api, config.swPath);
    if (result.ok) setState('on');
    else setState(result.reason === 'permission-denied' ? 'denied' : 'failed');
  };

  return (
    <Box
      {...CARD}
      direction="row"
      align="center"
      justify="between"
      gap={2}
      data-testid="web-push-device-setup"
    >
      <Box direction="column" minWidth={0}>
        <Text variant="body" size="sm" weight="semibold">
          {messages.devicePushTitle}
        </Text>
        <Text variant="caption" size="xs" color="secondary">
          {statusText(state, messages)}
        </Text>
      </Box>
      {state !== 'on' ? (
        <Button
          variant="outline"
          color="primary"
          size="sm"
          disabled={state === 'busy' || state === 'checking'}
          onClick={() => void enable()}
          dataTestId="web-push-enable"
        >
          {state === 'busy' ? messages.devicePushEnabling : messages.devicePushEnable}
        </Button>
      ) : null}
    </Box>
  );
}
