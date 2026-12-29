/**
 * What "+N" opens: everything after the head, in the queue's order, each row
 * opening its own item. Late rows wear a square and calm ones a dot, so the
 * shape says it as well as the hue.
 */
import type { JSX } from 'react';

import { Popover } from '@12-apps/ui/data-display/Popover';
import { Box } from '@12-apps/ui/mui/Box';
import type { Theme } from '@12-apps/ui/mui/styles';
import { softSignal } from '@12-apps/ui/tokens';

import type { AttentionEntry } from '../core';

import { severityFill } from './attention-button';
import { FLOATING_MARGIN_PX, FLOATING_PAPER } from './floating';
import type { AttentionMessages } from './messages';
import { RowActionsSlot } from '../../row-actions-slot';
import { actionsOf, minutesOf, type AttentionKindView, type AttentionViews } from './views';

/**
 * The minutes' ink on a row's soft tint. The light theme's dark tones read on
 * its pale tints; the dark theme's tints are dark, so there the minutes take
 * the LIGHT tone of the same signal — a dark tone there was barely legible.
 */
function waitedInk(theme: Theme, calm: boolean): string {
  if (theme.palette.mode === 'dark') return calm ? theme.palette.success.light : theme.palette.warning.light;
  return calm ? theme.palette.success.dark : severityFill(theme, 'spent');
}

const ROW_SX = {
  display: 'flex',
  width: '100%',
  alignItems: 'center',
  gap: 1.25,
  minHeight: 48,
  px: 1,
  py: 0.75,
  border: 0,
  borderRadius: 1,
  color: 'text.primary',
  font: 'inherit',
  textAlign: 'left',
  cursor: 'pointer',
  '&:focus-visible': {
    outline: 2,
    outlineStyle: 'solid',
    outlineColor: 'primary.main',
  },
} as const;

/** The air between the list and the dock it hangs off. */
const LIST_GAP_PX = 10;

export interface AttentionOthersListProps {
  /** The DOCK — the button and its "+N" — so the list clears the button too. */
  readonly anchor: HTMLElement | null;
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
  const calm = entry.severity === 'calm';
  const actions = actionsOf(view, entry.item, onClose);
  const withActions = actions !== null;
  return (
    <Box component="li" {...(withActions ? { sx: { display: 'flex', flexDirection: 'column', gap: 0.5 } } : {})}>
      <Box
        component="button"
        type="button"
        aria-label={`${spoken ?? title}, ${what}, ${waited}, ${messages.severity[entry.severity]}`}
        data-testid={`attention-others-${entry.item.id}`}
        data-severity={entry.severity}
        onClick={() => onPick(entry)}
        sx={{
          ...ROW_SX,
          // The row's own wash: the soft amber for anything late, the soft green while calm.
          bgcolor: (theme: Theme) => softSignal(theme, calm ? 'success' : 'warning'),
        }}
      >
        <Box
          component="span"
          aria-hidden
          sx={{
            width: 12,
            height: 12,
            flexShrink: 0,
            // A shape as well as a colour: the late are squares, the calm round.
            borderRadius: calm ? '50%' : '2px',
            // Amber for every late row, the spent ones included: the shape and
            // the time carry the rest.
            bgcolor: (theme: Theme) => (calm ? theme.palette.success.main : theme.palette.warning.main),
          }}
        />
        <Box component="span" aria-hidden sx={{ flex: 1, minWidth: 0, fontSize: 14, overflowWrap: 'anywhere' }}>
          <strong>{title}</strong> · {what}
        </Box>
        <Box
          component="span"
          aria-hidden
          sx={{
            whiteSpace: 'nowrap',
            fontSize: 13,
            color: (theme: Theme) => waitedInk(theme, calm),
          }}
        >
          {waited}
        </Box>
      </Box>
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
function placeList(
  anchor: HTMLElement | null,
  side: 'left' | 'right',
): { readonly at: { top: number; left: number }; readonly below: boolean; readonly room: number } | null {
  if (anchor === null) return null;
  const rect = anchor.getBoundingClientRect();
  const below = rect.top < window.innerHeight / 2;
  const room = (below ? window.innerHeight - rect.bottom : rect.top) - LIST_GAP_PX - FLOATING_MARGIN_PX;
  const top = below ? rect.bottom + LIST_GAP_PX : rect.top - LIST_GAP_PX;
  return { at: { top, left: rect[side] }, below, room };
}

export function AttentionOthersList({
  anchor,
  side,
  entries,
  views,
  messages,
  onClose,
  onPick,
}: AttentionOthersListProps): JSX.Element {
  const place = placeList(anchor, side);
  return (
    <Popover
      open={place !== null && entries.length > 0}
      anchorReference="anchorPosition"
      anchorPosition={place?.at}
      onClose={onClose}
      transformOrigin={{ vertical: place?.below === true ? 'top' : 'bottom', horizontal: side }}
      marginThreshold={FLOATING_MARGIN_PX}
      PaperProps={FLOATING_PAPER}
      dataTestId="attention-others-list"
    >
      <Box
        sx={{
          p: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 0.5,
          // Never wider than the screen less the popover's 16px margins: at
          // 320px a fixed width ran 9px off the left edge.
          // The board's 270px is its content box; with the 8px padding and the
          // paper's 1px edge the list is 288px wide.
          width: 'min(286px, calc(100vw - 26px))',
          boxSizing: 'border-box',
          ...(place === null ? {} : { maxHeight: place.room, overflowY: 'auto' }),
        }}
      >
        <Box component="strong" sx={{ fontSize: 14, p: '4px 6px 6px' }}>
          {messages.pendingTitle ?? messages.othersTitle}
        </Box>
        <Box
          component="ul"
          aria-label={messages.pendingTitle ?? messages.othersTitle}
          sx={{ listStyle: 'none', m: 0, p: 0, display: 'flex', flexDirection: 'column', gap: 0.5 }}
        >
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
