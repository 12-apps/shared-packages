/**
 * What "+N" opens: everything after the head, in the queue's order, each row
 * opening its own item. Late rows wear a square and calm ones a dot, so the
 * shape says it as well as the hue.
 */
import type { ComponentProps, JSX } from 'react';

import { Popover } from '@12-apps/ui/data-display/Popover';
import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { useUiTheme } from '@12-apps/ui/provider';
import { Text } from '@12-apps/ui/typography/Text';

import type { AttentionEntry } from '../core';

import { RowActionsSlot } from '../../react/row-actions-slot';
import { inheritedTracking } from './inherited-tracking';
import type { AttentionMessages } from './messages';
import { actionsOf, minutesOf, type AttentionKindView, type AttentionViews } from './views';

/** A row's own button: at least 48px tall, its words from the left. */
const ROW = {
  direction: 'row',
  width: '100%',
  align: 'center',
  gap: 1.25,
  minHeight: 'px(48)',
  px: 1,
  py: 0.75,
  bordered: true,
  borderWidth: 0,
  radius: '1x',
  cursor: 'pointer',
  focusRing: { width: 2, color: 'primary', offset: 0 },
} as const;

/**
 * A row's wash, its marker and its minutes, by whether it is late: amber for
 * every late row, the spent ones included, green while calm. The shape says it
 * as well as the colour: the late are squares, the calm round. By night the
 * washes are dark, so there the minutes take the light step of their colour.
 */
const LOOKS = {
  calm: { wash: 'soft-success', marker: { bg: 'success', radius: '50%' }, color: 'success', ink: { light: 'dark', dark: 'light' } },
  late: { wash: 'soft-warning', marker: { bg: 'warning', radius: 2 }, color: 'warning', ink: { light: 'deep', dark: 'light' } },
} as const;

/** The air between the list and the dock it hangs off. */
const LIST_GAP_PX = 10;
/** The room kept between the list and the window's edge. */
const EDGE_GAP_PX = 8;

export interface AttentionOthersListProps {
  /** The DOCK — the button and its "+N" — so the list clears the button too. */
  readonly anchor: ComponentProps<typeof Popover>['anchorEl'];
  /** The side the dock rests on: the list lines up with its outer edge. */
  readonly side: 'left' | 'right';
  readonly entries: readonly AttentionEntry[];
  readonly views: AttentionViews;
  readonly messages: AttentionMessages;
  readonly onClose: () => void;
  readonly onPick: (entry: AttentionEntry) => void;
}

/** One waiting thing in the list: its marker, its name, and how long. */
function OtherRow({
  entry,
  view,
  messages,
  onPick,
  onClose,
}: {
  readonly entry: AttentionEntry;
  readonly view: AttentionKindView;
  readonly messages: AttentionMessages;
  readonly onPick: (entry: AttentionEntry) => void;
  readonly onClose: () => void;
}): JSX.Element {
  const { title, what, spoken } = view.describe(entry.item);
  const waited = messages.waited(minutesOf(entry.waitedMs), entry.waitedMs);
  const { mode } = useUiTheme().palette;
  const look = LOOKS[entry.severity === 'calm' ? 'calm' : 'late'];
  const actions = actionsOf(view, entry.item, onClose);
  const withActions = actions !== null;
  return (
    <Box component="li" role="listitem" {...(withActions ? { direction: 'column', gap: 0.5 } : {})}>
      <BoxButton
        type="button"
        aria-label={`${spoken ?? title}, ${what}, ${waited}, ${messages.severity[entry.severity]}`}
        data-testid={`attention-others-${entry.item.id}`}
        data-severity={entry.severity}
        onClick={() => onPick(entry)}
        bg={look.wash}
        {...ROW}
      >
        <Box component="span" aria-hidden width="px(12)" height="px(12)" shrink={0} {...look.marker} />
        <Box component="span" aria-hidden flex={1} minWidth={0} direction="column">
          <Text size={14} lineHeight={1.5} tracking={0} align="start" wrapAnywhere>
            <Text as="strong" size={14} weight="bold" lineHeight={1.5} tracking={0}>
              {title}
            </Text>{' '}
            · {what}
          </Text>
        </Box>
        <Box component="span" aria-hidden direction="column">
          <Text size={13} lineHeight={1.5} tracking={0} noWrap color={look.color} ink={look.ink[mode]}>
            {waited}
          </Text>
        </Box>
      </BoxButton>
      {withActions ? (
        <RowActionsSlot label={title} testId={`attention-actions-${entry.item.id}`}>
          {actions}
        </RowActionsSlot>
      ) : null}
    </Box>
  );
}

/**
 * Above the dock, 10px clear of the button, unless the reader dragged it into
 * the top half of the screen — then under it; lined up with its outer edge;
 * and no taller than the room on that side, so a long list scrolls there
 * rather than slide over the dock it hangs off.
 */
export function AttentionOthersList({
  anchor,
  side,
  entries,
  views,
  messages,
  onClose,
  onPick,
}: AttentionOthersListProps): JSX.Element {
  const heading = messages.pendingTitle ?? messages.othersTitle;
  return (
    <Popover
      variant="raised"
      open={anchor !== null && entries.length > 0}
      anchorEl={anchor}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: side }}
      transformOrigin={{ vertical: 'top', horizontal: side }}
      edgeGap={EDGE_GAP_PX}
      flip
      fit
      paperStyle={{ marginTop: LIST_GAP_PX }}
      dataTestId="attention-others-list"
    >
      {/* 286px is the board's 270px and the padding; on a narrower screen, what the paper has. */}
      <Box p={1} direction="column" gap={0.5} width="px(286)" maxWidth="100%">
        <Box px={0.75} pt={0.5} pb={0.75} direction="column">
          <Text as="strong" size={14} weight="bold" lineHeight={1.5} tracking={inheritedTracking(14)}>
            {heading}
          </Text>
        </Box>
        <Box component="ul" role="list" plain aria-label={heading} direction="column" gap={0.5}>
          {entries.map((entry) => {
            const view = views[entry.kind.id];
            if (view === undefined) return null;
            return (
              <OtherRow
                key={entry.item.id}
                entry={entry}
                view={view}
                messages={messages}
                onPick={onPick}
                onClose={onClose}
              />
            );
          })}
        </Box>
      </Box>
    </Popover>
  );
}
