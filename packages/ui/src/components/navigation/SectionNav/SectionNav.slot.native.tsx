import * as React from 'react';
import { Pressable, StyleSheet, Text as RNText, View } from 'react-native';

import type { SectionNavCopy } from '../../../copy';

import type { SectionNavDestination } from './SectionNav.base';
import { destinationState, isDimmed, quietNamer, shownCount } from './SectionNav.helpers';
import { FOCUS_RING_WIDTH, LABEL_GAP_UNITS, SLOT_ICON_SIZE, SLOT_PILL, slotLabelWeight } from './SectionNav.metrics';
import { CountedIcon, MAX_LABEL_SCALE, NavIcon, labelStyle, ringStyle } from './SectionNav.look.native';
import { litPill, navMuted, navRing, pressedSlot } from './SectionNav.paint';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { dimmedInk } from '../../../tokens/dimmed-ink';
import type { UiTheme } from '../../../tokens/theme';

interface SlotProps {
  destination: SectionNavDestination;
  copy: SectionNavCopy;
  testId: string;
  compact: boolean;
}

/** The slot's name: its label, then what its badges say. A device reads the slot as one control. */
function slotName(destination: SectionNavDestination, copy: SectionNavCopy): string {
  const { label, badge, quietBadge, quietBadgeLabel } = destination;
  const count = shownCount(badge);
  const quiet = shownCount(quietBadge);
  return [
    label,
    badge === '!' ? (copy.attention ?? copy.badge(1)) : count === undefined ? undefined : copy.badge(count),
    quiet === undefined ? undefined : quietNamer(copy, quietBadgeLabel)(quiet),
  ]
    .filter(Boolean)
    .join(', ');
}

/**
 * The slot's two inks. The lit label is in the body ink, so its words keep their
 * contrast; a `dimmed` slot still answers a tap, so its ink is held at the
 * theme's contrast on the bar's paper.
 */
function slotInks(theme: UiTheme, lit: boolean, notLive: boolean, dimmed: boolean): { icon: string; label: string } {
  const { text } = theme.palette;
  const off = dimmed ? dimmedInk(theme) : text.disabled;
  const resting = notLive ? off : navMuted(theme);
  return { icon: lit && !notLive ? litPill(theme).ink : resting, label: lit ? text.primary : resting };
}

/**
 * How the slot answers a press, in the web's order: `disabled` takes none, an
 * in-flight one stays focusable and drops it, a `dimmed` one still calls the
 * host, which says why the act cannot be done now.
 */
function slotPress({ disabled, loading, dimmed, onSelect }: SectionNavDestination) {
  return {
    // `undefined`, not `false`: on a device a `disabled` that is set overrides `aria-disabled`.
    disabled: disabled === true || undefined,
    'aria-disabled': disabled === true || loading === true || dimmed === true,
    'aria-busy': loading === true || undefined,
    onPress: loading === true ? undefined : () => onSelect?.(),
  };
}

/** What says the slot is on: the present place of a set of places, or a toggle. */
function slotOn({ href, active }: SectionNavDestination) {
  const on = { accessibilityState: { selected: active === true } };
  if (href !== undefined) return { ...on, 'aria-current': active === true ? ('page' as const) : undefined };
  return active === undefined ? {} : { ...on, 'aria-pressed': active };
}

/** One place or one act of the bar: icon over label, its counts on the icon. The whole slot is the target. */
export function SectionNavSlot({ destination, copy, testId, compact }: SlotProps): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const { lit } = destinationState(destination);
  const press = slotPress(destination);
  const notLive = press['aria-disabled'];
  const ink = slotInks(theme, lit, notLive, isDimmed(destination));
  const held = pressedSlot(theme, ink, lit);
  const answers = press.onPress !== undefined;
  return (
    <Pressable
      role="button"
      aria-label={slotName(destination, copy)}
      {...slotOn(destination)}
      {...press}
      {...handlers}
      {...webData(lit ? { lit: 'true' } : {})}
      testID={testId}
      style={({ pressed }) => [
        styles.slot,
        { gap: compact ? 0 : theme.spacing(LABEL_GAP_UNITS), backgroundColor: pressed && answers ? held.ground : 'transparent' },
        ringStyle(theme, focused, -FOCUS_RING_WIDTH, navRing(theme, held.ground)),
      ]}
    >
      {({ pressed }) => (
        <>
          <CountedIcon count={destination.badge} quiet={destination.quietBadge} testId={`${testId}-badge`}>
            <View
              testID={`${testId}-pill`}
              style={{
                paddingHorizontal: theme.spacing(SLOT_PILL.sideUnits),
                paddingVertical: theme.spacing(SLOT_PILL.endUnits),
                borderRadius: SLOT_PILL.radius,
                backgroundColor: lit ? litPill(theme).ground : 'transparent',
              }}
            >
              <NavIcon icon={destination.icon} loading={destination.loading === true} notLive={notLive} size={SLOT_ICON_SIZE} ink={(pressed && answers ? held : ink).icon} />
            </View>
          </CountedIcon>
          {compact ? null : (
            <RNText
              numberOfLines={1}
              maxFontSizeMultiplier={MAX_LABEL_SCALE}
              style={[labelStyle(theme, (pressed && answers ? held : ink).label, slotLabelWeight({ lit, notLive })), styles.label]}
            >
              {destination.label}
            </RNText>
          )}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slot: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
  // The room that keeps two cut labels apart.
  label: { maxWidth: '100%', paddingHorizontal: 4 },
});
