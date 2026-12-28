import * as React from 'react';
import { View, type ViewStyle } from 'react-native';

import type { ResizeHandle } from './Resizable.base';
import { EN_US_RESIZABLE_LABELS } from './Resizable.en-US';
import { defaultHandles, nudgedTo, resizedTo, sidesOf, steppedTo, type Bounds, type Size } from './Resizable.geometry';
import { DEFAULT_BOX_PX, RESIZABLE, RESIZABLE_TOUCH } from './Resizable.metrics';
import type { ResizableProps } from './Resizable.types.native';
import { ResizeHandleArea } from './ResizeHandleArea.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';

interface ResizeInput {
  width: number;
  height: number;
  bounds: Bounds;
  onResize: ResizableProps['onResize'];
}

/** The box's size: the caller's until a drag or a step changes it, and again when the caller gives another. */
function useResize({ width, height, bounds, onResize }: ResizeInput) {
  const [size, setSize] = React.useState<Size>({ width, height });
  // The size a drag or a step starts from: two steps can arrive before one render.
  const current = React.useRef<Size>(size);
  const grabbed = React.useRef<Size>(size);

  React.useEffect(() => {
    current.current = { width, height };
    setSize(current.current);
  }, [width, height]);

  const resize = (next: Size): void => {
    current.current = next;
    setSize(next);
    onResize?.(next.width, next.height);
  };

  return {
    size,
    onGrab: () => {
      grabbed.current = current.current;
    },
    onDrag: (handle: ResizeHandle, delta: { x: number; y: number }) =>
      resize(resizedTo(handle, delta, grabbed.current, bounds)),
    onStep: (handle: ResizeHandle, direction: 1 | -1) =>
      resize(steppedTo(handle, direction, current.current, bounds, RESIZABLE_TOUCH.stepShare)),
    onKey: (handle: ResizeHandle, key: string): boolean => {
      const next = nudgedTo(handle, key, current.current, bounds, RESIZABLE_TOUCH.stepShare);
      if (next) resize(next);
      return next !== null;
    },
  };
}

type Limits = Pick<ResizableProps, 'minWidth' | 'maxWidth' | 'minHeight' | 'maxHeight'>;

const boundsOf = ({
  minWidth = DEFAULT_BOX_PX.min,
  maxWidth = DEFAULT_BOX_PX.max,
  minHeight = DEFAULT_BOX_PX.min,
  maxHeight = DEFAULT_BOX_PX.max,
}: Limits): Bounds => ({ width: { min: minWidth, max: maxWidth }, height: { min: minHeight, max: maxHeight } });

/** Room for the touch areas on the sides that have a handle, so none of them lies over a neighbour. */
function handleRoom(handles: readonly ResizeHandle[]): ViewStyle {
  const room = (side: 'top' | 'right' | 'bottom' | 'left'): number =>
    handles.some((handle) => Object.values(sidesOf(handle)).includes(side)) ? RESIZABLE_TOUCH.area : 0;
  return {
    paddingTop: room('top'),
    paddingRight: room('right'),
    paddingBottom: room('bottom'),
    paddingLeft: room('left'),
  };
}

/**
 * The native `Resizable`: a box a finger resizes by its handles.
 *
 * - A device has no hover, so the handles are always seen, in the look the web
 *   gives them under the mouse. Each has a 44 dp touch area outside the box:
 *   the component is that much larger than its box on every side with a handle.
 * - A screen reader's increment and decrement resize too, by a twentieth of the
 *   way from min to max.
 * - In a browser each handle is a tab stop, and an arrow moves it that far.
 */
export function Resizable(props: ResizableProps): React.JSX.Element {
  const {
    children,
    variant = 'both',
    width = DEFAULT_BOX_PX.start,
    height = DEFAULT_BOX_PX.start,
    minWidth,
    maxWidth,
    minHeight,
    maxHeight,
    onResize,
    disabled = false,
    handles = defaultHandles(variant),
    labels,
    style,
    ...rest
  } = props;
  const theme = useUiTheme();
  const bounds = boundsOf({ minWidth, maxWidth, minHeight, maxHeight });
  const { size, ...actions } = useResize({ width, height, bounds, onResize });
  const shown = disabled ? [] : handles;

  return (
    <View {...withoutTestIdProps(rest)} style={[handleRoom(shown), style]}>
      <View style={size}>
        <View
          testID={resolveTestId(rest, 'resizable')}
          style={{
            ...size,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: theme.palette.divider,
            borderRadius: theme.spacing(RESIZABLE.radiusUnits),
          }}
        >
          {renderTextChildren(children, { ...muiTypeStyle(theme, 'body1'), color: theme.palette.text.primary })}
        </View>
        {shown.map((handle) => (
          <ResizeHandleArea
            key={handle}
            handle={handle}
            label={labels?.[handle] ?? EN_US_RESIZABLE_LABELS[handle]}
            size={size}
            bounds={bounds}
            testId={childTestId(rest, `handle-${handle}`, 'resizable')}
            {...actions}
          />
        ))}
      </View>
    </View>
  );
}

(Resizable as InlineLevel).inlineLevel = false;
