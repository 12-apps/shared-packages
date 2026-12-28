'use client';

import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import type { ButtonProps } from '@mui/material/Button/index.js';
import { type Theme, useTheme } from '@mui/material/styles/index.js';

import { OnPageTheme } from '../../../provider/PageTheme';
import { pageAround } from '../../../tokens/page-around';
import { onGrounds, solidRole } from '../../../tokens/palette-role';
import { sxRem } from '../../../tokens/relative';
import type { Ground } from '../../../tokens/surface-theme';
import { PANEL_DISMISS_ATTRIBUTE } from '../../feedback/Dialog/Dialog.focus';
import type { HeaderButtonBaseProps } from './HeaderButton.base';
import {
  HEADER_BUTTON_COLLAPSE_BELOW,
  HEADER_BUTTON_FONT_SIZE,
  HEADER_BUTTON_GAP_UNITS,
  HEADER_BUTTON_PADDING_UNITS,
} from './HeaderButton.metrics';

export interface HeaderButtonProps extends HeaderButtonBaseProps {
  onClick?: ButtonProps['onClick'];
  /** MUI variant. @default 'contained' */
  variant?: ButtonProps['variant'];
  /** MUI color. @default 'primary' */
  color?: ButtonProps['color'];
  fullWidth?: boolean;
  /**
   * Marks the button as its panel's own Fechar or Voltar: as the first control of a
   * `StackedModal` panel it then gets no first focus. See `PANEL_DISMISS_ATTRIBUTE`.
   */
  'data-panel-dismiss'?: boolean;
}

/**
 * What a filled button paints at rest and hovered: the role as MUI's Button is given it on these grounds
 * (`tokens/hover-overrides`), or MUI's own greys for `inherit`.
 */
const filledGround = (theme: Theme, color: ButtonProps['color'] = 'primary'): Ground => {
  const { grey, mode } = theme.palette;
  if (color === 'inherit') return { fills: mode === 'light' ? [grey[300], grey.A100] : [grey[800], grey[700]] };
  const held = onGrounds(theme);
  const { main, hover } = solidRole(held, held.palette[color]);
  return { fills: [main, hover] };
};

/**
 * What a filled button lays over a coloured surface, which a glyph in it reads on: its fill, or its wash while
 * disabled. Nothing on the page, null on a surface while the button paints none ({@link OnPageTheme}'s `fill`).
 */
const useOwnFill = ({ variant, color, disabled }: Pick<HeaderButtonProps, 'variant' | 'color' | 'disabled'>): Ground | string | null | undefined => {
  const theme = useTheme();
  if (!pageAround(theme)) return undefined;
  if (variant !== 'contained') return null;
  return disabled ? theme.palette.action.disabledBackground : filledGround(theme, color);
};

/**
 * A page-header action that adapts to width: below `collapseBelow` it renders
 * ONLY its icon (compact, so several fit one line on phones); at/above it renders
 * the icon + text label. The accessible name is always `text`, so the icon-only
 * state stays labeled for screen readers.
 */
export function HeaderButton({
  text,
  icon,
  endIcon,
  onClick,
  variant = 'contained',
  color = 'primary',
  disabled,
  collapseBelow = HEADER_BUTTON_COLLAPSE_BELOW,
  fullWidth,
  dataTestId,
  [PANEL_DISMISS_ATTRIBUTE]: panelDismiss,
  ...aria
}: HeaderButtonProps): React.JSX.Element {
  // Hide the label below the breakpoint; keep the icon(s). `gap` collapses around
  // the display:none label, so on mobile it reads as a compact icon button.
  const labelDisplay = { xs: 'none', [collapseBelow]: 'inline' };
  const horizontalPad = { xs: HEADER_BUTTON_PADDING_UNITS.collapsed, [collapseBelow]: HEADER_BUTTON_PADDING_UNITS.expanded };
  const ground = useOwnFill({ variant, color, disabled });
  return (
    <Button
      variant={variant}
      color={color}
      size="medium"
      onClick={onClick}
      disabled={disabled}
      fullWidth={fullWidth}
      aria-label={typeof text === 'string' ? text : undefined}
      aria-haspopup={aria['aria-haspopup']}
      aria-expanded={aria['aria-expanded']}
      data-testid={dataTestId}
      // `false` must drop the attribute: React writes `data-*="false"`, and the focus reads presence.
      {...{ [PANEL_DISMISS_ATTRIBUTE]: panelDismiss || undefined }}
      sx={{
        minWidth: 0,
        gap: HEADER_BUTTON_GAP_UNITS,
        px: horizontalPad,
        py: 1,
        fontSize: sxRem(HEADER_BUTTON_FONT_SIZE),
        textTransform: 'none',
      }}
    >
      <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center' }}>
        <OnPageTheme paper={false} fill={ground}>
          {icon}
        </OnPageTheme>
      </Box>
      <Box component="span" sx={{ display: labelDisplay }}>
        {text}
      </Box>
      {endIcon != null && (
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center' }}>
          <OnPageTheme paper={false} fill={ground}>
            {endIcon}
          </OnPageTheme>
        </Box>
      )}
    </Button>
  );
}
