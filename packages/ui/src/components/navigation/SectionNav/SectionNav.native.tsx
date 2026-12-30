import * as React from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { barSlots } from './SectionNav.helpers';
import { sectionNavBarInset } from './SectionNav.inset.native';
import { RAISED_SIDE_UNITS, SLOT_ICON_SIZE, SLOT_PILL, sectionNavBarMetrics } from './SectionNav.metrics';
import { SectionNavRaised } from './SectionNav.raised.native';
import { countRoom, raisedCap } from './SectionNav.room';
import { SectionNavSlot } from './SectionNav.slot.native';
import type { SectionNavProps } from './SectionNav.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { asPage } from '../../../platform/as-page.native';
import { useOptionalSafeAreaInsets } from '../../../platform/safe-area.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

const HAIRLINE = 1;

/**
 * The bar's width: the window's until it has been laid out (most bars span it,
 * so nothing shifts then). Only a bar that `needs` it renders again for it; the
 * others keep it aside, for a count that arrives later.
 */
function useBarWidth(needs: boolean, windowWidth: number): [number, (event: LayoutChangeEvent) => void] {
  const laidOut = React.useRef<number>(undefined);
  const [width, setWidth] = React.useState<number>();
  React.useLayoutEffect(() => {
    if (needs) setWidth(laidOut.current);
  }, [needs]);
  const onLayout = (event: LayoutChangeEvent): void => {
    laidOut.current = event.nativeEvent.layout.width;
    if (needs) setWidth(laidOut.current);
  };
  return [width ?? windowWidth, onLayout];
}

/**
 * A section's own navigation, or a screen's acts pinned at its foot, as a
 * bottom bar. It knows no product: the host decides every slot, icon, count and
 * which one is on.
 *
 * With a `primary`, the bar's box starts at the top of the raised button and a
 * negative margin gives that strip back to the page, so the button is inside its
 * parent and the bar still takes `sectionNavBarInset` of the column. The strip
 * lets a touch beside the button through to the page.
 */
export const SectionNav = asPage(function SectionNav({
  label,
  destinations,
  primary,
  copy,
  dataTestId = 'section-nav',
  compact = false,
}: SectionNavProps): React.JSX.Element {
  const theme = useUiTheme();
  const { bottom } = useOptionalSafeAreaInsets();
  const lift = primary ? sectionNavBarMetrics(compact).raisedLift : 0;
  const height = lift + sectionNavBarInset(theme, { compact, bottomInset: bottom });
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const sides = theme.spacing(2 * SLOT_PILL.sideUnits);
  const count = countRoom(destinations.at(-1)?.badge, fontScale);
  const room = count === undefined ? undefined : sides + count;
  const [width, onLayout] = useBarWidth(room !== undefined && primary !== undefined, windowWidth);
  const cap =
    room === undefined
      ? undefined
      : raisedCap({
          bar: width,
          room,
          others: destinations.length - 1,
          pill: sides + SLOT_ICON_SIZE,
          raised: theme.spacing(2 * RAISED_SIDE_UNITS) + sectionNavBarMetrics(compact).raisedSize,
        });
  return (
    <View
      onLayout={onLayout}
      role="navigation"
      aria-label={label}
      testID={dataTestId}
      style={[styles.bar, { height, marginTop: -lift, paddingBottom: bottom }]}
    >
      <View
        testID={`${dataTestId}-surface`}
        style={[
          styles.surface,
          { top: lift, backgroundColor: theme.palette.background.paper, borderTopColor: theme.palette.divider },
        ]}
      />
      {barSlots(destinations, false, primary !== undefined).map((slot, index, slots) => {
        if (slot.kind === 'destination') {
          const { destination } = slot;
          return (
            <View
              key={`dest-${destination.id}`}
              style={[
                styles.cell,
                { marginTop: lift + HAIRLINE },
                room === undefined ? undefined : [styles.roomed, { minWidth: index === slots.length - 1 ? room : 0 }],
              ]}
            >
              <SectionNavSlot
                destination={destination}
                copy={copy}
                testId={destination.dataTestId ?? `${dataTestId}-dest-${destination.id}`}
                compact={compact}
              />
            </View>
          );
        }
        if (!primary) return null;
        return (
          <SectionNavRaised key="primary" action={primary} testId={primary.dataTestId ?? `${dataTestId}-primary`} compact={compact} cap={cap} />
        );
      })}
    </View>
  );
});

(SectionNav as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  bar: { flexGrow: 0, flexShrink: 0, flexDirection: 'row', alignItems: 'stretch', pointerEvents: 'box-none' },
  surface: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: HAIRLINE },
  // Over the raised button, so that a wide count beside it is not covered.
  cell: { flex: 1, minWidth: 0, zIndex: 1 },
  // Equal slots again, by shrinking from the whole bar: Yoga GROWS a slot from its least width, not up to it.
  roomed: { flexGrow: 0, flexShrink: 1, flexBasis: '100%' },
});
