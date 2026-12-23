import type { Theme } from '@mui/material/styles/index.js';

import { rem, remPx } from '../../../tokens/relative';

import type { ResizeHandle } from './Resizable.base';
import type { Axis } from './Resizable.geometry';
import { DEFAULT_BOX_PX, RESIZABLE } from './Resizable.metrics';
import type { ResizableProps } from './Resizable.types';

export const handleStyle = (theme: Theme, handle: ResizeHandle, active: boolean) => {
  const baseStyle = {
    position: 'absolute' as const,
    backgroundColor: theme.palette.primary.main,
    opacity: 0,
    transition: theme.transitions.create('opacity'),
    '&:hover': {
      opacity: RESIZABLE.hoverOpacity,
    },
    ...(active ? { opacity: RESIZABLE.activeOpacity } : {}),
  };

  switch (handle) {
    case 'right':
      return {
        ...baseStyle,
        top: 0,
        right: rem(theme, -2),
        width: rem(theme, RESIZABLE.bar),
        height: '100%',
        cursor: 'ew-resize',
      };
    case 'bottom':
      return {
        ...baseStyle,
        bottom: rem(theme, -2),
        left: 0,
        width: '100%',
        height: rem(theme, RESIZABLE.bar),
        cursor: 'ns-resize',
      };
    case 'bottomRight':
      return {
        ...baseStyle,
        bottom: rem(theme, -2),
        right: rem(theme, -2),
        width: rem(theme, RESIZABLE.dot),
        height: rem(theme, RESIZABLE.dot),
        cursor: 'nw-resize',
        borderRadius: '50%',
      };
    default:
      return baseStyle;
  }
};

type ResizableDefaultedKeys = 'variant' | 'disabled';

type ResolvedResizableProps = ResizableProps &
  Required<Pick<ResizableProps, ResizableDefaultedKeys>>;

const RESIZABLE_DEFAULTS: Pick<ResizableProps, ResizableDefaultedKeys> = {
  variant: 'both',
  disabled: false,
};

/**
 * Where the box starts, in the px a drag runs in. The consumer's sizes are
 * design px, like every other size in the package; a drag is pointer pixels,
 * so the live size is px from here on.
 */
export const startSizePx = (theme: Theme, width?: number, height?: number) => ({
  width: remPx(theme, width ?? DEFAULT_BOX_PX.start),
  height: remPx(theme, height ?? DEFAULT_BOX_PX.start),
});

/** One axis's clamp, from the consumer's design px to the px a drag runs in. */
export const axisPx = (theme: Theme, min?: number, max?: number): Axis => ({
  min: remPx(theme, min ?? DEFAULT_BOX_PX.min),
  max: remPx(theme, max ?? DEFAULT_BOX_PX.max),
});

// Strips explicitly-undefined props before the merge, so `minWidth={undefined}`
// still falls back to the default exactly as a destructuring default would.
const definedProps = (props: ResizableProps): Partial<ResizableProps> =>
  Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  ) as Partial<ResizableProps>;

export const resolveResizableProps = (props: ResizableProps): ResolvedResizableProps =>
  ({ ...RESIZABLE_DEFAULTS, ...definedProps(props) }) as ResolvedResizableProps;
