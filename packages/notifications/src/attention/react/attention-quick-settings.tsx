/**
 * The compact twin of `AttentionPreferencesPanel`: one small round button for
 * a sheet's header, opening the same choices in a popover — headings short,
 * no hints. One store behind both, so a change in either is the other's too.
 */
import { useRef, useState, type ComponentRef, type JSX, type ReactNode } from 'react';

import { Popover } from '@12-apps/ui/data-display/Popover';
import { GlyphIcon } from '@12-apps/ui/icons/GlyphIcon';
import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { useUiColor } from '@12-apps/ui/provider';
import { Text } from '@12-apps/ui/typography/Text';

import { useCanVibrate } from './alerts';
import { inheritedTracking } from './inherited-tracking';
import type { AttentionPreferencesMessages } from './messages';
import { Action, Choices, Hint, type AttentionPushState } from './preferences-parts';
import {
  useAttentionPreferences,
  type AttentionPreferences,
  type AttentionPreferencesStore,
} from './preferences';

interface PanelParts {
  readonly store: AttentionPreferencesStore;
  readonly preferences: AttentionPreferences;
  readonly messages: AttentionPreferencesMessages;
}

const BELL = 'M8 17V11a4 4 0 0 1 8 0v6l1.5 1.5h-11zM10.5 20.5h3';

/** A bell with waves (something on) or struck through (everything off). */
const ALERTS_ON = {
  name: 'alerts-on',
  strokeWidth: 2,
  paths: [BELL, 'M4.5 8.5a6 6 0 0 0 0 6M2 6.5a9 9 0 0 0 0 10M19.5 8.5a6 6 0 0 1 0 6M22 6.5a9 9 0 0 1 0 10'],
} as const;
const ALERTS_OFF = { name: 'alerts-off', strokeWidth: 2, paths: [BELL, 'M4 4l16 16'] } as const;

/** Is any channel on, as far as this device can honour it? */
function anyOn(
  preferences: AttentionPreferences,
  push: AttentionPushState | undefined,
  canVibrate: boolean,
): boolean {
  const vibrates = canVibrate && preferences.vibration !== 'off';
  const pushes = push?.enabled === true && preferences.push !== 'off';
  return preferences.sound !== 'off' || vibrates || pushes;
}

function QuickGroup({
  title,
  first,
  children,
}: {
  readonly title: string;
  readonly first?: boolean;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <Box direction="column" gap={0.5} {...(first ? {} : { bordered: 'top', pt: 1 })}>
      <Text as="strong" size={13} weight="bold" lineHeight={1.5} tracking={inheritedTracking(13)}>
        {title}
      </Text>
      {children}
    </Box>
  );
}

function QuickChoices({
  store,
  preferences,
  messages,
  push,
}: PanelParts & { readonly push?: AttentionPushState }): JSX.Element {
  const vibrates = useCanVibrate();
  return (
    <Box role="group" aria-label={messages.quickLabel} p={1} direction="column" gap={1} width="px(276)" maxWidth="100%">
      <QuickGroup title={messages.sound.shortTitle} first>
        <Choices
          channel="sound"
          words={messages.sound}
          value={preferences.sound}
          onChange={(sound) => store.write({ sound })}
          disabled={false}
          compact
        />
      </QuickGroup>
      <QuickGroup title={messages.vibration.shortTitle}>
        <Choices
          channel="vibration"
          words={messages.vibration}
          value={vibrates ? preferences.vibration : 'off'}
          onChange={(vibration) => store.write({ vibration })}
          disabled={!vibrates}
          compact
        />
        {!vibrates && <Hint>{messages.vibration.unavailableShort}</Hint>}
      </QuickGroup>
      {push !== undefined && (
        <QuickGroup title={messages.push.shortTitle}>
          {push.available && !push.enabled && (
            <Action onClick={push.enable} solid>
              {messages.push.enable}
            </Action>
          )}
          <Choices
            channel="push"
            words={messages.push}
            value={push.enabled ? preferences.push : 'off'}
            onChange={(level) => store.write({ push: level })}
            disabled={!push.enabled}
            compact
          />
          {!push.available && <Hint>{messages.push.unavailable}</Hint>}
        </QuickGroup>
      )}
    </Box>
  );
}

/** The air between the bell and the choices it drops. */
const DROP_GAP_PX = 8;
/** The room kept between the choices and the window's edge. */
const EDGE_GAP_PX = 8;
/**
 * The choices are no taller than the room left under the bell, so they scroll
 * there rather than rise over it and the header it belongs to. Under this much
 * room they may rise, as a popover does.
 */
const FIT = { from: 200 } as const;

/** The bell as the renderer draws it: the `<button>` in a browser, the view on a device. */
type Bell = ComponentRef<typeof BoxButton>;

export interface AttentionQuickSettingsProps {
  readonly store: AttentionPreferencesStore;
  readonly messages: AttentionPreferencesMessages;
  readonly push?: AttentionPushState;
  /**
   * The trigger's diameter in px — 44 by default, a full touch target; a host
   * sets its header's own icon size so the bell is its neighbours' twin.
   */
  readonly size?: number;
  /**
   * Where the choices' right edge lines up, in viewport px — the header's last
   * control, say, so they hang under the whole row of round buttons. Omitted,
   * the bell's own right edge.
   */
  readonly rightEdge?: (anchor: Bell) => number | null;
}

export function AttentionQuickSettings({
  store,
  messages,
  push,
  size = 44,
  rightEdge,
}: AttentionQuickSettingsProps): JSX.Element {
  const preferences = useAttentionPreferences(store);
  const bell = useRef<Bell>(null);
  const [anchor, setAnchor] = useState<Bell | null>(null);
  const ink = useUiColor('text.primary');
  const on = anyOn(preferences, push, useCanVibrate());
  return (
    <>
      <BoxButton
        ref={bell}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={anchor !== null}
        aria-label={messages.quickLabel}
        data-testid="attention-quick-settings"
        data-on={on}
        onClick={() => setAnchor(bell.current)}
        width={`px(${size})`}
        height={`px(${size})`}
        p={0}
        shrink={0}
        align="center"
        justify="center"
        bordered
        bg="paper"
        radius="50%"
        cursor="pointer"
        focusRing={{ width: 2, color: 'primary', offset: 2 }}
      >
        <GlyphIcon glyph={on ? ALERTS_ON : ALERTS_OFF} size="px(20)" color={ink} />
      </BoxButton>
      <Popover
        variant="raised"
        open={anchor !== null}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        anchorX={() => (anchor === null ? null : (rightEdge?.(anchor) ?? null))}
        edgeGap={EDGE_GAP_PX}
        fit={FIT}
        paperStyle={{ marginTop: DROP_GAP_PX }}
        dataTestId="attention-quick-settings-panel"
      >
        <QuickChoices store={store} preferences={preferences} messages={messages} push={push} />
      </Popover>
    </>
  );
}
