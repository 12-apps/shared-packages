import type { PaperProps } from '@mui/material/Paper/index.js';
import MuiPopover from '@mui/material/Popover/index.js';
import { useTheme, type SxProps, type Theme } from '@mui/material/styles/index.js';
import useForkRef from '@mui/material/utils/useForkRef.js';
import * as React from 'react';

import type { PopoverPlaceProps } from './Popover.base';
import { POPOVER_BORDER, POPOVER_EDGE_GAP } from './Popover.metrics';
import { placedPaperSx, type PopoverPaperArgs } from './Popover.paper';
import type { PopoverProps } from './Popover.types';
import { anchoredPoint, type AnchoredPoint } from '../../../platform/anchored-point';
import { remPx } from '../../../tokens/relative';
import { PLAIN_PAPER } from '../../../utils/raised-paper';

/** The caller's own place, `edgeGap` as `edge`, still in design px. */
export interface PopoverPlace extends Omit<PopoverPlaceProps, 'edgeGap'> {
  edge: PopoverPlaceProps['edgeGap'];
}

/** Whether the caller asks for more than MUI's own placing does. */
export const asksForAPlace = (place: PopoverPlace): boolean =>
  Object.values(place).some((given) => given !== undefined);

type Anchoring = Pick<
  PopoverProps,
  'anchorEl' | 'anchorReference' | 'anchorPosition' | 'anchorOrigin' | 'transformOrigin'
>;

interface PlacedPopoverProps
  extends Omit<PopoverProps, 'PaperProps' | 'variant' | 'maxWidth' | 'paperStyle' | keyof PopoverPlaceProps> {
  testId: string;
  place: PopoverPlace;
  look: PopoverPaperArgs;
  /** The styled paper, with what these say about it between its own look and the caller's `sx`. */
  paperWith: (said: SxProps<Theme>[]) => PaperProps;
}

/** Where the paper stands on this render, its design lengths in px as drawn. */
const measure = (anchoring: Anchoring, { place, look }: Pick<PlacedPopoverProps, 'place' | 'look'>, theme: Theme): AnchoredPoint =>
  anchoredPoint(anchoring, {
    ...place,
    edge: remPx(theme, place.edge ?? POPOVER_EDGE_GAP),
    away: remPx(theme, look.paperStyle?.marginTop ?? 0),
    trim: look.variant === 'bare' ? 0 : 2 * POPOVER_BORDER.width,
  });

/**
 * Places the paper again while it is open whenever what its place is read from
 * may have moved: the window's size, a scroll outside the paper, and the size
 * of the anchor and of the paper itself.
 */
function useFollowed(open: boolean, paper: HTMLElement | null, anchorEl: PopoverProps['anchorEl']): void {
  const [, placeAgain] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => {
    if (!open) return undefined;
    const onScroll = (event: Event): void => {
      if (!(event.target instanceof Node && paper?.contains(event.target))) placeAgain();
    };
    window.addEventListener('resize', placeAgain);
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    const sizes = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => placeAgain());
    const anchor = typeof anchorEl === 'function' ? anchorEl() : anchorEl;
    for (const node of [paper, anchor]) if (node instanceof Element) sizes?.observe(node);
    return () => {
      window.removeEventListener('resize', placeAgain);
      document.removeEventListener('scroll', onScroll, { capture: true });
      sizes?.disconnect();
    };
  }, [open, paper, anchorEl]);
}

/** The place read on this render; a closing paper keeps the last one, whatever became of its anchor. */
function usePlaced(anchoring: Anchoring, props: PlacedPopoverProps): AnchoredPoint | null {
  const theme = useTheme();
  const last = React.useRef<AnchoredPoint | null>(null);
  const now = props.open && typeof window !== 'undefined' ? measure(anchoring, props, theme) : null;
  React.useEffect(() => {
    if (now !== null) last.current = now;
  });
  return now ?? last.current;
}

/** A modal popover whose place is worked out here (`anchor-side.ts`) and only held inside the window by MUI. */
export const PlacedPopover = React.forwardRef<HTMLDivElement, PlacedPopoverProps>(function PlacedPopover(props, ref) {
  const { testId, place, look, paperWith, anchorReference, anchorPosition, anchorOrigin, transformOrigin, ...rest } = props;
  const theme = useTheme();
  const [paper, setPaper] = React.useState<HTMLElement | null>(null);
  const placed = usePlaced({ anchorEl: rest.anchorEl, anchorReference, anchorPosition, anchorOrigin, transformOrigin }, props);
  useFollowed(rest.open, paper, rest.anchorEl);
  const paperProps = paperWith([PLAIN_PAPER, ...placedPaperSx({ ...look, edge: place.edge, room: placed?.maxHeight })]);
  const paperRef = useForkRef(setPaper, (paperProps as React.RefAttributes<HTMLElement>).ref);
  return (
    <MuiPopover
      ref={ref}
      data-testid={testId}
      {...rest}
      anchorReference="anchorPosition"
      anchorPosition={placed?.position}
      transformOrigin={placed?.transformOrigin}
      marginThreshold={remPx(theme, place.edge ?? POPOVER_EDGE_GAP)}
      PaperProps={{ ...paperProps, ref: paperRef } as PaperProps}
    />
  );
});
