import type { PopoverOrigin } from '@mui/material/Popover/index.js';
import Popper, { type PopperProps } from '@mui/material/Popper/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { POPOVER_EDGE_GAP } from './Popover.metrics';
import type { PopoverProps } from './Popover.types';
import { remPx } from '../../../tokens/relative';

const ON_SERVER = typeof window === 'undefined';

/** React 18 warns of a layout effect in a server render, where neither runs. */
const useBrowserLayoutEffect = ON_SERVER ? React.useEffect : React.useLayoutEffect;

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

/**
 * Where a notice at a position is drawn. A function, which `Popper` calls after
 * it mounts: given none, it reads `document` while rendering for an anchor that
 * is not an element, and a server has no `document`.
 */
const pageBody = () => document.body;

type NoticeAnchor = PopperProps['anchorEl'];

/** An anchor that says only when asked, after the mount, where it stands. */
const isAsked = (anchor: NoticeAnchor): boolean => Boolean(anchor) && !('ownerDocument' in (anchor as object));

/**
 * The body of the element the anchor gives; the page's for a virtual one, and
 * nothing while a function finds none. Not told by `nodeType`, which a virtual
 * anchor has too.
 */
function bodyOf(anchor: NoticeAnchor): HTMLElement | undefined {
  const held = typeof anchor === 'function' ? anchor() : anchor;
  if (!held) return undefined;
  return 'ownerDocument' in held ? (held as Element).ownerDocument.body : document.body;
}

/**
 * Where a notice held to `anchor` is drawn. The portal asks as it mounts, and an
 * open notice again after each render, since one function may find its element
 * only later, in another document. An answer of nothing moves nothing.
 */
function useHome(anchor: NoticeAnchor, open: boolean): HTMLElement | (() => HTMLElement) | undefined {
  const [body, setBody] = React.useState<HTMLElement>();
  const asked = isAsked(anchor);
  useBrowserLayoutEffect(() => {
    const found = open && asked ? bodyOf(anchor) : undefined;
    if (found) setBody(found);
  });
  const first = React.useCallback(() => bodyOf(anchor) ?? document.body, [anchor]);
  return asked ? (body ?? first) : undefined;
}

/**
 * What the popper is held to: the caller's anchor or, with `anchorReference`
 * at `anchorPosition`, an empty box at that point of the window. By value:
 * `Popper` builds its popper again whenever the anchor is a new object. Only an
 * element holds the paper to its side (`tether`): at a point past the edge of the
 * window the paper stays inside, as the modal popover does.
 */
function useNoticeAnchor(props: Pick<PopoverProps, 'open' | 'anchorEl' | 'anchorReference' | 'anchorPosition' | 'anchorOrigin'>) {
  const { open, anchorEl, anchorReference, anchorPosition, anchorOrigin = TOP_LEFT } = props;
  const { top, left } = (anchorReference === 'anchorPosition' && anchorPosition) || {};
  const point = React.useMemo(
    () =>
      top === undefined || left === undefined
        ? undefined
        : { getBoundingClientRect: () => new DOMRect(left, top, 0, 0) },
    [top, left],
  );
  // In its place (`disablePortal`) `Popper` asks a function while it renders. On a server that has no
  // page to look in, and nothing written there depends on the answer.
  const held = ON_SERVER && typeof anchorEl === 'function' ? null : (anchorEl as NoticeAnchor);
  const home = useHome(held, open && !point);
  return point
    ? { anchor: point, origin: TOP_LEFT, tether: false, home: pageBody }
    : { anchor: held, origin: anchorOrigin, tether: true, home };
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
  const { open, keepMounted, container, disablePortal, sx, className, style, id, children, testId } = props;
  const { transformOrigin = TOP_LEFT, paperStyle } = props;
  const { anchor, origin, tether, home } = useNoticeAnchor(props);
  const theme = useTheme();
  const marginTop = paperStyle?.marginTop === undefined ? 0 : remPx(theme, paperStyle.marginTop);
  const edgeGap = remPx(theme, POPOVER_EDGE_GAP);
  const { vertical: anchorY, horizontal: anchorX } = origin;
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
      { name: 'preventOverflow', options: { padding: edgeGap, altAxis: true, tether } },
    ],
    [anchorY, anchorX, paperY, paperX, marginTop, edgeGap, tether],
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
      anchorEl={anchor}
      placement="bottom"
      modifiers={modifiers}
      keepMounted={keepMounted ?? false}
      container={container ?? home}
      disablePortal={disablePortal ?? false}
      role="presentation"
      aria-hidden
    >
      {children}
    </Popper>
  );
});
