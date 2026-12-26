import { useTheme } from '@mui/material/styles/index.js';
import type { SxProps, Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { BOX_BUTTON_SHADE } from './BoxButton.metrics';
import type { BoxButtonProps } from './BoxButton.types';
import { fixedElement } from '../fixed-element';

/** `hover="shade"`, written ahead of the caller's `sx`: where a pointer hovers, and never on a disabled button. */
const shadeSx = (mode: Theme['palette']['mode']): SxProps<Theme> => ({
  '@media (hover: hover)': { '&:hover:not(:disabled)': { filter: `brightness(${BOX_BUTTON_SHADE[mode]})` } },
});

/** The caller's `sx` as the entries of a list. */
const sxList = (sx: BoxButtonProps['sx']): readonly unknown[] => (Array.isArray(sx) ? sx : sx === undefined ? [] : [sx]);

/**
 * The layout `Box` as a `<button>`: the browser's own button, with nothing
 * reset and no look added. Without a `type` it submits its form, as any
 * `<button>` does. For a list row that is one button, use `RowButton`.
 */
export const BoxButton: React.ForwardRefExoticComponent<BoxButtonProps & React.RefAttributes<HTMLButtonElement>> = React.forwardRef(
  ({ hover, ...props }: BoxButtonProps, ref: React.Ref<HTMLButtonElement>) => {
    const { mode } = useTheme().palette;
    // Unset, the props reach `Box` as the caller wrote them.
    return fixedElement('button', hover === 'shade' ? { ...props, sx: [shadeSx(mode), ...sxList(props.sx)] } : props, ref);
  },
);

BoxButton.displayName = 'BoxButton';
