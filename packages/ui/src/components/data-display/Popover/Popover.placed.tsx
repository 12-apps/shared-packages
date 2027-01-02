import type { PaperProps } from '@mui/material/Paper/index.js';
import MuiPopover from '@mui/material/Popover/index.js';
import { useTheme, type SxProps, type Theme } from '@mui/material/styles/index.js';
import useForkRef from '@mui/material/utils/useForkRef.js';
import * as React from 'react';

import type { PopoverCorner, PopoverPlaceProps } from './Popover.base';
import { POPOVER_BORDER, POPOVER_EDGE_GAP } from './Popover.metrics';
import { placedPaperSx, type PopoverPaperArgs } from './Popover.paper';
import type { PopoverProps } from './Popover.types';
import type { AnchorRect } from '../../../platform/anchor-placement';
import { standBySide } from '../../../platform/anchor-side';
import { remPx } from '../../../tokens/relative';

/** Whether the caller asks for more than MUI's own placing does. */
export const asksForAPlace = (place: PopoverPlaceProps): boolean =>
  Object.values(place).some((given) => given !== undefined);

type Anchoring = Pick<
  PopoverProps,
  'anchorEl' | 'anchorReference' | 'anchorPosition' | 'anchorOrigin' | 'transformOrigin'
>;
type Origin = NonNullable<PopoverProps['anchorOrigin']>;

interface PlacedPopoverProps
  extends Omit<PopoverProps, 'PaperProps' | 'variant' | 'maxWidth' | 'paperStyle' | keyof PopoverPlaceProps> {
  testId: string;
  place: PopoverPlaceProps;
  look: PopoverPaperArgs;
  /** The styled paper, with what these say about it between its own look and the caller's `sx`. */
  paperWith: (said: SxProps<Theme>[]) => PaperProps;
}

const TOP_LEFT: Origin = { vertical: 'top', horizontal: 'left' };

/** The anchor's box, as MUI finds it: no element to measure is the page's body. */
function boxOf({ anchorEl, anchorReference, anchorPosition }: Anchoring): AnchorRect {
  if (anchorReference === 'anchorPosition' && anchorPosition !== undefined) {
    return { x: anchorPosition.left, y: anchorPosition.top, width: 0, height: 0 };
  }
  const source = typeof anchorEl === 'function' ? anchorEl() : anchorEl;
  const { left, top, width, height } = (source ?? document.body).getBoundingClientRect();
  return { x: left, y: top, width, height };
}

const isCorner = (origin: Origin): origin is PopoverCorner =>
  origin.vertical === 'top' || origin.vertical === 'bottom';

const SHARES: Record<string, number> = { top: 0, left: 0, center: 0.5, bottom: 1, right: 1 };
const along = (size: number, at: number | string): number => (typeof at === 'number' ? at : size * (SHARES[at] ?? 0));

interface Placed {
  position: { top: number; left: number };
  transformOrigin: Origin;
  maxHeight: number | undefined;
}

/** The point the paper is held to now, its corner there, and the room it has. */
function measure(anchoring: Anchoring, { place, look }: Pick<PlacedPopoverProps, 'place' | 'look'>, theme: Theme): Placed {
  const { anchorOrigin = TOP_LEFT, transformOrigin = TOP_LEFT } = anchoring;
  const anchor = boxOf(anchoring);
  const offsetY = remPx(theme, look.paperStyle?.marginTop ?? 0);
  const corners = { anchorOrigin: anchorOrigin as PopoverCorner, transformOrigin: transformOrigin as PopoverCorner };
  const stand =
    isCorner(anchorOrigin) && isCorner(transformOrigin)
      ? standBySide({
          ...corners,
          ...place,
          anchor,
          window: { width: window.innerWidth, height: window.innerHeight },
          edgeGap: remPx(theme, place.edgeGap ?? POPOVER_EDGE_GAP),
          offsetY,
          border: look.variant === 'bare' ? 0 : 2 * POPOVER_BORDER.width,
        })
      : { ...corners, offsetY };
  return {
    position: {
      top: anchor.y + along(anchor.height, stand.anchorOrigin.vertical) + stand.offsetY,
      left: place.anchorX?.() ?? anchor.x + along(anchor.width, stand.anchorOrigin.horizontal),
    },
    transformOrigin: stand.transformOrigin,
    maxHeight: 'maxHeight' in stand ? stand.maxHeight : undefined,
  };
}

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
function usePlaced(anchoring: Anchoring, props: PlacedPopoverProps): Placed | null {
  const theme = useTheme();
  const last = React.useRef<Placed | null>(null);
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
  const edgeGap = place.edgeGap ?? POPOVER_EDGE_GAP;
  const paperProps = paperWith(placedPaperSx({ ...look, edgeGap, maxHeight: placed?.maxHeight }));
  const paperRef = useForkRef(setPaper, (paperProps as React.RefAttributes<HTMLElement>).ref);
  return (
    <MuiPopover
      ref={ref}
      data-testid={testId}
      {...rest}
      anchorReference="anchorPosition"
      anchorPosition={placed?.position}
      transformOrigin={placed?.transformOrigin}
      marginThreshold={remPx(theme, edgeGap)}
      PaperProps={{ ...paperProps, ref: paperRef } as PaperProps}
    />
  );
});
