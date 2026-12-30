import type { TimelineLabels } from '../../../copy/labels';
import DotIcon from '@mui/icons-material/Circle';
import ExpandIcon from '@mui/icons-material/ExpandMore';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import Card from '@mui/material/Card/index.js';
import CardContent from '@mui/material/CardContent/index.js';
import Chip from '@mui/material/Chip/index.js';
import Collapse from '@mui/material/Collapse/index.js';
import Fade from '@mui/material/Fade/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Stack from '@mui/material/Stack/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, keyframes, styled, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { areDetailsOpen, entranceDelayMs, hasToggle, isMirrored, metadataLines, type TimelineOrientation, type TimelineVariant } from './timeline-model';
import { TIMELINE_METRICS as M } from './Timeline.metrics';
import type { TimelineItem } from './Timeline.types';
import { uiInk } from '../../../tokens/ui-ink';
import { onMedia } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';
import { OnPage } from '../../../platform/on-page';

const slideInAnimation = (theme: Theme) =>
  keyframes`from { opacity: 0; transform: translateX(${rem(theme, M.slide.fromX)}); } to { opacity: 1; transform: translateX(0); }`;
const pulseAnimation = keyframes`0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(${M.pulse.scale}); opacity: ${M.pulse.opacity}; }`;

const TimelineItemContainer = styled(Box, {
  shouldForwardProp: (prop) => !['animated', 'alternating', 'index'].includes(prop as string),
})<{
  animated: boolean;
  alternating: boolean;
  index: number;
  orientation: TimelineOrientation;
}>(({ theme, animated, alternating, index, orientation }) => ({
  display: 'flex',
  gap: theme.spacing(M.gapUnits),
  position: 'relative',
  ...(animated && {
    animation: `${slideInAnimation(theme)} ${M.slide.durationMs / 1000}s ease ${entranceDelayMs(index) / 1000}s both`,
  }),
  ...(orientation === 'vertical' &&
    alternating && {
      flexDirection: isMirrored(index, alternating) ? 'row-reverse' : 'row',
      textAlign: isMirrored(index, alternating) ? 'right' : 'left',
    }),
  ...(orientation === 'horizontal' && {
    flexDirection: 'column',
    alignItems: 'center',
    minWidth: rem(theme, M.itemMinWidth),
  }),
}));

const TimelineConnector = styled(Box, {
  shouldForwardProp: (prop) => !['isLast'].includes(prop as string),
})<{
  orientation: TimelineOrientation;
  isLast: boolean;
}>(({ theme, orientation, isLast }) => ({
  position: 'absolute',
  background: `linear-gradient(180deg, ${theme.palette.primary.main} 0%, ${alpha(theme.palette.primary.main, 0.3)} 100%)`,
  ...(orientation === 'vertical'
    ? {
        width: rem(theme, M.connector.thickness),
        height: isLast ? 0 : `calc(100% + ${rem(theme, 16)})`,
        left: rem(theme, M.connector.inset),
        top: rem(theme, M.dot.size),
      }
    : {
        height: rem(theme, M.connector.thickness),
        width: isLast ? 0 : rem(theme, M.connector.length),
        top: rem(theme, M.connector.inset),
        left: rem(theme, M.dot.size),
      }),
}));

const TimelineDot = styled(Box, {
  shouldForwardProp: (prop) => !['dotColor', 'hasIcon', 'animated'].includes(prop as string),
})<{ dotColor?: string; hasIcon: boolean; animated: boolean }>(({ theme, dotColor, hasIcon, animated }) => ({
  width: rem(theme, M.dot.size),
  height: rem(theme, M.dot.size),
  borderRadius: '50%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: dotColor
    ? `linear-gradient(135deg, ${dotColor} 0%, ${alpha(dotColor, 0.8)} 100%)`
    : `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.light} 100%)`,
  boxShadow: `${rems(theme, 0, M.dot.shadow.offsetY, M.dot.shadow.blurRadius)} ${alpha(dotColor || theme.palette.primary.main, M.dot.shadow.alpha)}`,
  border: `${rem(theme, M.dot.borderWidth)} solid ${theme.palette.background.paper}`,
  zIndex: 1,
  flexShrink: 0,
  ...(animated && {
    animation: `${pulseAnimation} ${M.pulse.durationMs / 1000}s ease infinite`,
  }),
  '& svg': {
    fontSize: rem(theme, hasIcon ? M.dot.iconSize : M.dot.plainIconSize),
    color: theme.palette.background.paper,
  },
}));

const TimelineCard = styled(Card, {
  shouldForwardProp: (prop) => !['timelineVariant', 'isClickable'].includes(prop as string),
})<{ timelineVariant: TimelineVariant; isClickable: boolean }>(
  ({ theme, timelineVariant, isClickable }) => ({
    flex: 1,
    // Side by side the card is centred in its column, and one wider than that would cover its neighbours.
    maxWidth: '100%',
    background: `linear-gradient(135deg, ${alpha(theme.palette.background.paper, M.card.paperAlpha)} 0%, ${alpha(theme.palette.background.paper, 0.8)} 100%)`,
    backdropFilter: `blur(${rem(theme, 10)})`,
    WebkitBackdropFilter: `blur(${rem(theme, 10)})`,
    border: `1px solid ${alpha(theme.palette.divider, M.card.borderAlpha)}`,
    // The card hides what runs past it, so a word longer than its line breaks.
    overflowWrap: 'break-word',
    transition: theme.transitions.create(['transform', 'box-shadow']),
    ...(isClickable && {
      cursor: 'pointer',
      '&:hover': {
        transform: `translateY(${rem(theme, M.card.liftY)})`,
        boxShadow: theme.shadows[8],
      },
    }),
    ...(timelineVariant === 'compact' && {
      padding: theme.spacing(M.card.compactPaddingUnits),
      '& .MuiCardContent-root': {
        padding: 0,
        '&:last-child': {
          paddingBottom: 0,
        },
      },
    }),
  }),
);

const TimelineTimestamp = styled(Typography)(({ theme }) => ({
  color: theme.palette.text.secondary,
  fontSize: rem(theme, M.timestamp.fontSize),
  fontWeight: 500,
  letterSpacing: rem(theme, M.timestamp.letterSpacing),
  textTransform: 'uppercase',
}));

const MetadataChip = styled(Chip)(({ theme }) => ({
  height: 'auto',
  minHeight: rem(theme, M.chip.minHeight),
  fontSize: rem(theme, M.chip.fontSize),
  background: alpha(theme.palette.primary.main, M.chip.fillAlpha),
  border: `1px solid ${alpha(theme.palette.primary.main, M.chip.borderAlpha)}`,
  // Words too long for the card go on to the next line, off the chip's edge.
  '& .MuiChip-label': {
    paddingBlock: rem(theme, M.chip.paddingVertical),
    whiteSpace: 'normal',
    overflowWrap: 'anywhere',
  },
}));

// Description, metadata chips and the action button, revealed on expand — or
// always, in the detailed variant.
const TimelineDetails: React.FC<{
  item: TimelineItem;
  isExpanded: boolean;
  variant: TimelineVariant;
  reduced: boolean;
}> = ({ item, isExpanded, variant, reduced }) => {
  const open = areDetailsOpen(isExpanded, variant);
  const timeout = reduced ? 0 : undefined;

  return (
    <Collapse in={open} timeout={timeout}>
      <Fade in={open} timeout={timeout}>
        <Stack spacing={1.5} sx={{ mt: 1 }}>
          {item.description && (
            <Typography variant="body2" color="text.secondary">
              {item.description}
            </Typography>
          )}

          {item.metadata && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {metadataLines(item).map(({ key, text }) => (
                <MetadataChip key={key} label={text} size="small" />
              ))}
            </Box>
          )}

          {item.action && (
            <Box>
              <Button
                size="small"
                variant="contained"
                onClick={(e) => {
                  e.stopPropagation();
                  item.action!.onClick();
                }}
                sx={(theme) => ({
                  background: `linear-gradient(135deg, ${uiInk(theme).celebration.violet[0]} 0%, ${uiInk(theme).celebration.violet[1]} 100%)`,
                  color: onMedia(theme),
                })}
              >
                {item.action.label}
              </Button>
            </Box>
          )}
        </Stack>
      </Fade>
    </Collapse>
  );
};

// Timestamp, title and the expand toggle.
const TimelineCardHeader: React.FC<{
  item: TimelineItem;
  variant: TimelineVariant;
  isExpanded: boolean;
  reduced: boolean;
  onExpandClick: (itemId: string, event: React.MouseEvent) => void;
  labels: TimelineLabels;
}> = ({ item, variant, isExpanded, reduced, onExpandClick, labels }) => (
  <Box
    sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}
  >
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <TimelineTimestamp data-testid="timeline-timestamp">
        {item.timestamp}
      </TimelineTimestamp>
      <Typography
        variant={variant === 'compact' ? 'body2' : 'h6'}
        fontWeight={variant === 'compact' ? 500 : 600}
        sx={{ mt: 0.5 }}
      >
        {item.title}
      </Typography>
    </Box>
    {hasToggle(item, variant) && (
      <IconButton
        size="small"
        onClick={(e) => onExpandClick(item.id, e)}
        aria-label={isExpanded ? labels.collapseDetails : labels.expandDetails}
        sx={{
          transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
          transition: reduced ? 'none' : `transform ${M.turnMs / 1000}s ease`,
        }}
      >
        <ExpandIcon />
      </IconButton>
    )}
  </Box>
);

// The card beside the rail: timestamp, title, expand toggle and the collapsible
// detail body.
const TimelineRowCard: React.FC<{
  item: TimelineItem;
  variant: TimelineVariant;
  isClickable: boolean;
  isExpanded: boolean;
  reduced: boolean;
  onItemClick?: (item: TimelineItem) => void;
  onExpandClick: (itemId: string, event: React.MouseEvent) => void;
  labels: TimelineLabels;
}> = ({ item, variant, isClickable, isExpanded, reduced, onItemClick, onExpandClick, labels }) => (
  <OnPage>
    <TimelineCard
      timelineVariant={variant}
      isClickable={isClickable}
      onClick={onItemClick ? () => onItemClick(item) : undefined}
      sx={reduced ? { transition: 'none' } : undefined}
      role="article"
      aria-label={labels.item(item.title)}
      data-testid="timeline-card"
    >
      <CardContent>
        <Stack spacing={1}>
          <TimelineCardHeader
            item={item}
            variant={variant}
            isExpanded={isExpanded}
            reduced={reduced}
            onExpandClick={onExpandClick}
            labels={labels}
          />

          {variant === 'compact' && item.description && (
            <Typography variant="caption" color="text.secondary">
              {item.description}
            </Typography>
          )}

          {variant !== 'compact' && (
            <TimelineDetails item={item} isExpanded={isExpanded} variant={variant} reduced={reduced} />
          )}
        </Stack>
      </CardContent>
    </TimelineCard>
  </OnPage>
);

// One entry: the dot and connector on the rail, and the card beside it.
export const TimelineRow: React.FC<{
  item: TimelineItem;
  index: number;
  isLast: boolean;
  variant: TimelineVariant;
  orientation: TimelineOrientation;
  showConnector: boolean;
  animated: boolean;
  alternating: boolean;
  isExpanded: boolean;
  reduced: boolean;
  onItemClick?: (item: TimelineItem) => void;
  onExpandClick: (itemId: string, event: React.MouseEvent) => void;
  labels: TimelineLabels;
}> = ({
  item,
  index,
  isLast,
  variant,
  orientation,
  showConnector,
  animated,
  alternating,
  isExpanded,
  reduced,
  onItemClick,
  onExpandClick,
  labels,
}) => {
  // The toggle has its own press: a card that only opens does nothing when it is pressed itself.
  const isClickable = !!onItemClick;

  return (
    <TimelineItemContainer
      key={item.id}
      animated={animated}
      alternating={alternating && orientation === 'vertical'}
      index={index}
      orientation={orientation}
      data-testid="timeline-item-container"
    >
      <Box sx={{ position: 'relative' }}>
        <TimelineDot
          dotColor={item.color}
          hasIcon={!!item.icon}
          animated={animated}
          data-testid="timeline-dot"
        >
          {item.icon ? (
            <Box data-testid="item-icon">{item.icon}</Box>
          ) : (
            <DotIcon data-testid="item-icon-default" />
          )}
        </TimelineDot>
        {showConnector && !isLast && (
          <TimelineConnector
            orientation={orientation}
            isLast={isLast}
            data-testid="timeline-connector"
          />
        )}
      </Box>

      <TimelineRowCard
        item={item}
        variant={variant}
        isClickable={isClickable}
        isExpanded={isExpanded}
        reduced={reduced}
        onItemClick={onItemClick}
        onExpandClick={onExpandClick}
        labels={labels}
      />
    </TimelineItemContainer>
  );
};
