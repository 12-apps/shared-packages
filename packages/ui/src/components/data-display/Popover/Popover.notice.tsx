import type { PopoverOrigin } from '@mui/material/Popover/index.js';
import Popper, { type PopperProps } from '@mui/material/Popper/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { POPOVER_EDGE_GAP } from './Popover.metrics';
import type { PopoverProps } from './Popover.types';
import { remPx } from '../../../tokens/relative';

const TOP_LEFT: PopoverOrigin = { vertical: 'top', horizontal: 'left' };

/** How far along a side an origin sits, as MUI's `Popover` reads it. */
function along(origin: PopoverOrigin['vertical'] | PopoverOrigin['horizontal'], length: number): number {
  if (typeof origin === 'number') return origin;
  if (origin === 'center') return length / 2;
  return origin === 'bottom' || origin === 'right' ? length : 0;
}

interface PopperBoxes {
  reference: { width: number; height: number };
  popper: { width: number; height: number };
}

/**
 * Where the origins put the popper, as an offset from popper.js' `bottom`
 * placement (centred under the anchor, the one a right-to-left page does not mirror).
 */
export function noticeOffset(anchorOrigin: PopoverOrigin, transformOrigin: PopoverOrigin, marginTop: number) {
  return ({ reference, popper }: PopperBoxes): [number, number] => [
    along(anchorOrigin.horizontal, reference.width) -
      along(transformOrigin.horizontal, popper.width) -
      (reference.width - popper.width) / 2,
    along(anchorOrigin.vertical, reference.height) -
      along(transformOrigin.vertical, popper.height) -
      reference.height +
      marginTop,
  ];
}

/** The caller's `data-*`, which a test or a page's own selector reads. */
function dataAttributes(props: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(props).filter(([key]) => key.startsWith('data-')));
}

interface NoticeProps extends Omit<PopoverProps, 'PaperProps' | 'children' | 'ref'> {
  /** The painted paper with the content in it. */
  children: React.ReactElement;
  testId: string;
}

/**
 * The non-modal popover: MUI's `Popper`, because its `Popover` is a `Modal`,
 * which hides the rest of the page from assistive technology for as long as it
 * is open. It stays inside the window and never flips; the caller gives the
 * side it already chose.
 */
export const PopoverNotice = React.forwardRef<HTMLDivElement, NoticeProps>(function PopoverNotice(props, ref) {
  const { open, anchorEl, keepMounted, container, disablePortal, sx, className, style, id, children, testId } = props;
  const { anchorOrigin = TOP_LEFT, transformOrigin = TOP_LEFT, paperStyle } = props;
  const theme = useTheme();
  const marginTop = paperStyle?.marginTop === undefined ? 0 : remPx(theme, paperStyle.marginTop);
  const edgeGap = remPx(theme, POPOVER_EDGE_GAP);
  const { vertical: anchorY, horizontal: anchorX } = anchorOrigin;
  const { vertical: paperY, horizontal: paperX } = transformOrigin;
  // By value: `Popper` builds its popper again whenever this array is a new one.
  const modifiers = React.useMemo<PopperProps['modifiers']>(
    () => [
      {
        name: 'offset',
        options: {
          offset: noticeOffset(
            { vertical: anchorY, horizontal: anchorX },
            { vertical: paperY, horizontal: paperX },
            marginTop,
          ),
        },
      },
      { name: 'flip', enabled: false },
      { name: 'preventOverflow', options: { padding: edgeGap, altAxis: true } },
    ],
    [anchorY, anchorX, paperY, paperX, marginTop, edgeGap],
  );
  return (
    <Popper
      data-testid={testId}
      {...dataAttributes(props)}
      ref={ref}
      id={id}
      className={className}
      style={{ ...style, pointerEvents: 'none' }}
      sx={[{ zIndex: 'tooltip' }, ...(Array.isArray(sx) ? sx : [sx ?? {}])]}
      open={open}
      anchorEl={anchorEl as PopperProps['anchorEl']}
      placement="bottom"
      modifiers={modifiers}
      keepMounted={keepMounted ?? false}
      container={container}
      disablePortal={disablePortal ?? false}
      role="presentation"
      aria-hidden
    >
      {children}
    </Popper>
  );
});
