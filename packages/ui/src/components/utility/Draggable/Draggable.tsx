import Box from '@mui/material/Box/index.js';
import { useTheme, type SxProps, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { splitTestId } from '../../../platform/test-id';
import { lengthCss } from '../../layout/Box/box-px-css';
import { BoxButton } from '../../layout/BoxButton/BoxButton';
import type { DraggableBaseProps, DraggableDrop } from './Draggable.base';
import { DRAGGABLE_SHADOW_FILTER, drawnAt, heldBy, lookOf, restingOf, shareOf, type Resting } from './Draggable.metrics';
import { usePointerDrag } from './use-pointer-drag';

export type {
  DraggableBaseProps,
  DraggableDrop,
  DraggableGap,
  DraggableLook,
  DraggableSize,
  DraggableSpot,
  DraggableState,
} from './Draggable.base';

/** The web `Draggable`: the shared contract, nothing more. */
export type DraggableProps = DraggableBaseProps;

/** A screen px, at any type scale: the unit a pointer is measured in. */
const screenPx = (theme: Theme, length: number): string => lengthCss(theme, `px(${length})`);

/** Across the screen: held by an edge, centred, or a share of the room its width leaves. */
function across(theme: Theme, { spot, size, sideGap }: Resting): SxProps<Theme> {
  const edge = heldBy(spot.x);
  if (edge) {
    return { [edge]: { xs: screenPx(theme, sideGap.xs), sm: screenPx(theme, sideGap.sm) } };
  }
  if (spot.x === 'center') return { left: '50%', transform: 'translateX(-50%)' };
  return { left: `max(0px, calc((100vw - ${screenPx(theme, size.width)}) * ${shareOf(spot.x)}))` };
}

/** Down the screen: on its foot, or a share of the room its height leaves, never under the foot. */
function down(theme: Theme, { spot, size, margin, foot }: Resting): SxProps<Theme> {
  const room = typeof foot === 'number' ? screenPx(theme, foot) : foot;
  if (spot.y === undefined) return { bottom: room };
  const share = shareOf(spot.y);
  const least = screenPx(theme, margin);
  const taken = screenPx(theme, size.height + 2 * margin);
  const height = screenPx(theme, size.height);
  const top = (screen: string): string =>
    `max(${least}, min(calc((${screen} - ${taken}) * ${share} + ${least}), calc(${screen} - ${room} - ${height})))`;
  // A drag measures the DYNAMIC viewport. `100vh` is the large one on a phone,
  // and would rest the box behind the browser's own bar; it stays for an
  // engine without `dvh`, which would drop the whole `top`.
  return { top: top('100vh'), '@supports (height: 100dvh)': { top: top('100dvh') } };
}

/** Wherever the drag has it. */
function underPointer(theme: Theme, drop: DraggableDrop, { draggedSize, margin = 0 }: DraggableBaseProps): SxProps<Theme> {
  const { left, top } = drawnAt(drop, draggedSize, margin);
  return { left: screenPx(theme, left), top: screenPx(theme, top) };
}

/** The hand: what says the box moves, and keeps a finger's drag from scrolling the page or selecting text. */
const handSx = (dragging: boolean): SxProps<Theme> => ({
  touchAction: 'none',
  userSelect: 'none',
  cursor: dragging ? 'grabbing' : 'grab',
});

/** The box takes no press; what a person presses inside it does. */
const PRESS_THROUGH_SX: SxProps<Theme> = {
  pointerEvents: 'none',
  '& button, & a, & input, & select, & textarea, & [data-ui-overlay]': { pointerEvents: 'auto' },
};

function useBoxSx(props: DraggableBaseProps, drop: DraggableDrop | null): SxProps<Theme> {
  const theme = useTheme();
  const { zIndex = theme.zIndex.drawer } = props;
  const resting = restingOf(props);
  const place = drop ? [underPointer(theme, drop, props)] : [across(theme, resting), down(theme, resting)];
  return [
    { position: 'fixed', zIndex, display: 'flex', alignItems: 'center' },
    { flexDirection: props.direction ?? 'row', gap: screenPx(theme, props.gap ?? 0) },
    ...place,
    props.onDrop ? handSx(drop !== null) : {},
    props.pressThrough && !props.onPress ? PRESS_THROUGH_SX : {},
    props.lifted ? { filter: drop ? DRAGGABLE_SHADOW_FILTER : 'none' } : {},
  ] as SxProps<Theme>;
}

/** What the box shows is centred in it, and a pointer over it says it is pressed: the hand of a drag goes over that. */
const CONTROL_SX: SxProps<Theme> = { justifyContent: 'center', cursor: 'pointer' };

/** The box as a control: its name, its state and what a press does. */
const controlOf = (props: DraggableBaseProps, onPress: () => void) => ({
  'aria-label': props['aria-label'],
  'aria-expanded': props['aria-expanded'],
  onClick: (): void => onPress(),
});

/** What is left for the element once the piece's own props are read: its `data-*` attributes. */
function dataOf(props: DraggableBaseProps): Record<string, unknown> {
  return Object.fromEntries(Object.entries(props).filter(([name]) => name.startsWith('data-')));
}

/**
 * A box held over the page that a person can drag.
 *
 * A press that travels is a drag: the box follows it inside the screen, and
 * `onDrop` says where it was let go. A press that does not travel is a tap of
 * whatever was pressed inside. The box is only a place: it has no role, no
 * name and no tab stop, and the keyboard is its children's own. With `onPress`
 * the box IS the control, one `<button>` that takes `look`.
 *
 * It is drawn where it is written, `position: fixed` and with no portal.
 */
export const Draggable = React.forwardRef<HTMLElement, DraggableProps>(function Draggable(props, ref) {
  const { testId, rest } = splitTestId(props);
  const { onDrop, margin = 0, children } = props;
  const { drop, handlers } = usePointerDrag(onDrop, margin);
  const sx = useBoxSx(props, drop);
  const dragging = drop !== null;
  const box = { ...dataOf(rest as DraggableBaseProps), 'data-testid': testId, ...(onDrop ? handlers : {}) };
  const drawn = typeof children === 'function' ? children({ dragging }) : children;
  if (props.onPress) {
    return (
      <BoxButton
        ref={ref as React.Ref<HTMLButtonElement>}
        type="button"
        {...lookOf(props.look, dragging)}
        {...box}
        {...controlOf(props, props.onPress)}
        sx={[CONTROL_SX, sx].flat()}
      >
        {drawn}
      </BoxButton>
    );
  }
  return (
    <Box ref={ref} {...box} sx={sx}>
      {drawn}
    </Box>
  );
});
