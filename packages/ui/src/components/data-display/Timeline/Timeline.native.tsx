import * as React from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { withToggled } from './timeline-model';
import { TIMELINE_METRICS as M } from './Timeline.metrics';
import { TimelineRow } from './Timeline.row.native';
import type { TimelineProps } from './Timeline.types.native';
import { EN_US_TIMELINE_LABELS } from '../../../copy/en-US.timeline';
import type { InlineLevel } from '../../../platform/inline-level';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveLabels } from '../../../utils/resolve-labels';

/**
 * The native `Timeline`: what happened and when, down a rail or side by side,
 * to the web's numbers. `horizontal` scrolls once its entries no longer fit.
 */
export function Timeline({
  items,
  variant = 'default',
  orientation = 'vertical',
  showConnector = true,
  animated = true,
  alternating = false,
  onItemClick,
  labels: labelOverrides,
  ...testIdProps
}: TimelineProps): React.JSX.Element {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const reduced = useReducedMotion();
  const labels = resolveLabels(EN_US_TIMELINE_LABELS, labelOverrides);
  const [openIds, setOpenIds] = React.useState<ReadonlySet<string>>(new Set());
  const gap = theme.spacing(M.gapUnits);
  const testID = resolveTestId(testIdProps, 'timeline-container');

  const rows = items.map((item, index) => (
    <TimelineRow
      key={item.id}
      item={item}
      index={index}
      isLast={index === items.length - 1}
      variant={variant}
      orientation={orientation}
      showConnector={showConnector}
      animated={animated}
      alternating={alternating}
      isExpanded={openIds.has(item.id)}
      reduced={reduced}
      onItemClick={onItemClick}
      onToggle={(id) => setOpenIds((open) => withToggled(open, id))}
      labels={labels}
    />
  ));

  if (orientation === 'vertical') {
    return (
      <View testID={testID} style={{ width: '100%', gap }}>
        {rows}
      </View>
    );
  }
  // As wide as the timeline, or as its entries at their least width: past that they scroll.
  const least = items.length * M.itemMinWidth * fontScale + Math.max(0, items.length - 1) * gap;
  return (
    <ScrollView
      horizontal
      testID={testID}
      style={{ width: '100%', flexGrow: 0 }}
      contentContainerStyle={{ width: '100%', minWidth: least, gap, paddingBottom: gap }}
    >
      {rows}
    </ScrollView>
  );
}

(Timeline as InlineLevel).inlineLevel = false;
