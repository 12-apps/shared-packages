import { useTheme } from '@mui/material/styles/index.js';
import type { SxProps, Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { BOX_BUTTON_SHADE } from './BoxButton.metrics';
import type { BoxButtonProps } from './BoxButton.types';
import { fixedElement } from '../fixed-element';
import { softLineSx } from '../soft-line-sx';

/** `hover="shade"`, written ahead of the caller's `sx`: where a pointer hovers, and never on a disabled button. */
const shadeSx = (mode: Theme['palette']['mode']): SxProps<Theme> => ({
  '@media (hover: hover)': { '&:hover:not(:disabled)': { filter: `brightness(${BOX_BUTTON_SHADE[mode]})` } },
});

/** `appearance="link"`: the browser's own button taken off, the words in the type and ink around them, the soft line under. */
const linkSx = (theme: Theme): object => ({
  appearance: 'none',
  margin: 0,
  padding: 0,
  border: 0,
  borderRadius: 0,
  outline: 0,
  backgroundColor: 'transparent',
  font: 'inherit',
  letterSpacing: 'inherit',
  color: 'inherit',
  verticalAlign: 'middle',
  userSelect: 'none',
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  '&:disabled': { cursor: 'default' },
  '&:focus-visible': { outline: 'auto' },
  ...softLineSx(theme),
});

/** The caller's `sx` as the entries of a list. */
const sxList = (sx: BoxButtonProps['sx']): readonly unknown[] => (Array.isArray(sx) ? sx : sx === undefined ? [] : [sx]);

/**
 * The layout `Box` as a `<button>`: the browser's own button, with nothing
 * reset and no look added. Without a `type` it submits its form, as any
 * `<button>` does. For a list row that is one button, use `RowButton`.
 */
export const BoxButton: React.ForwardRefExoticComponent<BoxButtonProps & React.RefAttributes<HTMLButtonElement>> = React.forwardRef(
  ({ hover, appearance, ...props }: BoxButtonProps, ref: React.Ref<HTMLButtonElement>) => {
    const { mode } = useTheme().palette;
    const looks = [...(hover === 'shade' ? [shadeSx(mode)] : []), ...(appearance === 'link' ? [linkSx] : [])];
    // Unset, the props reach `Box` as the caller wrote them.
    return fixedElement('button', looks.length > 0 ? { ...props, sx: [...looks, ...sxList(props.sx)] } : props, ref);
  },
);

BoxButton.displayName = 'BoxButton';
