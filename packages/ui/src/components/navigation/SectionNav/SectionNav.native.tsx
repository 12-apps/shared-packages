import * as React from 'react';
import { StyleSheet, View } from 'react-native';

import { barSlots } from './SectionNav.helpers';
import { sectionNavBarInset } from './SectionNav.inset.native';
import { sectionNavBarMetrics } from './SectionNav.metrics';
import { SectionNavRaised } from './SectionNav.raised.native';
import { SectionNavSlot } from './SectionNav.slot.native';
import type { SectionNavProps } from './SectionNav.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useOptionalSafeAreaInsets } from '../../../platform/safe-area.native';
import { OnPageTheme, usePageTheme } from '../../../provider/PageTheme.native';

const HAIRLINE = 1;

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
export function SectionNav({
  label,
  destinations,
  primary,
  copy,
  dataTestId = 'section-nav',
  compact = false,
}: SectionNavProps): React.JSX.Element {
  const theme = usePageTheme();
  const { bottom } = useOptionalSafeAreaInsets();
  const lift = primary ? sectionNavBarMetrics(compact).raisedLift : 0;
  const height = lift + sectionNavBarInset(theme, { compact, bottomInset: bottom });
  return (
    <View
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
      <OnPageTheme>
        {barSlots(destinations, false, primary !== undefined).map((slot) => {
          if (slot.kind === 'destination') {
            const { destination } = slot;
            return (
              <View key={`dest-${destination.id}`} style={[styles.cell, { marginTop: lift + HAIRLINE }]}>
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
            <SectionNavRaised key="primary" action={primary} testId={primary.dataTestId ?? `${dataTestId}-primary`} compact={compact} />
          );
        })}
      </OnPageTheme>
    </View>
  );
}

SectionNav.displayName = 'SectionNav';
(SectionNav as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  bar: { flexGrow: 0, flexShrink: 0, flexDirection: 'row', alignItems: 'stretch', pointerEvents: 'box-none' },
  surface: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: HAIRLINE },
  // Over the raised button, so that a wide count beside it is not covered.
  cell: { flex: 1, minWidth: 0, zIndex: 1 },
});
