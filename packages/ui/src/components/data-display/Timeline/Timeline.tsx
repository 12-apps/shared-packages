import { EN_US_TIMELINE_LABELS } from '../../../copy/en-US.timeline';
import { resolveLabels } from '../../../utils/resolve-labels';
import Box from '@mui/material/Box/index.js';
import { styled } from '@mui/material/styles/index.js';
import useMediaQuery from '@mui/material/useMediaQuery/index.js';
import type { FC } from 'react';
import React from 'react';
import { withToggled } from './timeline-model';
import { scrollbarInk } from './Timeline.ink';
import { TIMELINE_METRICS as M } from './Timeline.metrics';
import { TimelineRow } from './TimelineRow';
import type { TimelineProps } from './Timeline.types';
import { rem } from '../../../tokens/relative';

// ---

// --- Styled Components ---
const TimelineContainer = styled(Box)<{ orientation: 'vertical' | 'horizontal' }>(
  ({ theme, orientation }) => ({
    display: 'flex',
    flexDirection: orientation === 'vertical' ? 'column' : 'row',
    gap: theme.spacing(M.gapUnits),
    position: 'relative',
    width: '100%',
    ...(orientation === 'horizontal' && {
      overflowX: 'auto',
      paddingBottom: theme.spacing(M.gapUnits),
      '&::-webkit-scrollbar': {
        height: rem(theme, 8) },
      '&::-webkit-scrollbar-track': {
        background: scrollbarInk(theme).track,
        borderRadius: rem(theme, 4) },
      '&::-webkit-scrollbar-thumb': {
        background: scrollbarInk(theme).thumb,
        borderRadius: rem(theme, 4),
        '&:hover': {
          background: scrollbarInk(theme).thumbHeld } } }) }),
);


// ---

// Main component
export const Timeline: FC<TimelineProps> = ({
  items,
  variant = 'default',
  orientation = 'vertical',
  showConnector = true,
  animated = true,
  alternating = false,
  onItemClick,
  labels: labelOverrides }) => {
  const labels = resolveLabels(EN_US_TIMELINE_LABELS, labelOverrides);
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [expandedItems, setExpandedItems] = React.useState<ReadonlySet<string>>(new Set());

  const handleExpandClick = (itemId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    setExpandedItems((prev) => withToggled(prev, itemId));
  };

  return (
    <TimelineContainer
      orientation={orientation}
      data-testid="timeline-container"
    >
      {items.map((item, index) => (
        <TimelineRow
          key={item.id}
          item={item}
          index={index}
          isLast={index === items.length - 1}
          variant={variant}
          orientation={orientation}
          showConnector={showConnector}
          animated={animated && !reduced}
          reduced={reduced}
          alternating={alternating}
          isExpanded={expandedItems.has(item.id)}
          onItemClick={onItemClick}
          onExpandClick={handleExpandClick}
          labels={labels}
        />
      ))}
    </TimelineContainer>
  );
};

export default Timeline;
