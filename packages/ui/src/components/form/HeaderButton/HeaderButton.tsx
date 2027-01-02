'use client';

import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import type { ButtonProps } from '@mui/material/Button/index.js';
import { type Theme, useTheme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { inheritFill } from '../../../tokens/inherit-fill';
import { sxRem } from '../../../tokens/relative';
import { PANEL_DISMISS_ATTRIBUTE } from '../../feedback/Dialog/Dialog.focus';
import { plainButtonStates } from '../Button/Button.styles';
import { OnFill } from '../../layout/Box/on-fill';
import type { HeaderButtonBaseProps } from './HeaderButton.base';
import {
  HEADER_BUTTON_COLLAPSE_BELOW,
  HEADER_BUTTON_FONT_SIZE,
  HEADER_BUTTON_GAP_UNITS,
  HEADER_BUTTON_PADDING_UNITS,
  HEADER_BUTTON_PADDING_Y_UNITS,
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
 * A button in the page's own ink: MUI's two greys, held under the label it writes on them (the resting one where a tap
 * leaves `:hover` on), with the press and the ring of the library's own Button. MUI's ripple is the word's ink over the
 * word, which took it to 3.19 (FUT-8231).
 */
function inheritedStyles(theme: Theme, contained: boolean) {
  const { primary } = theme.palette.text;
  if (!contained) return plainButtonStates(theme, 'outline', { backgroundColor: 'transparent', color: 'inherit' });
  const backgroundColor = inheritFill(theme, false);
  const hover = { backgroundColor, '@media (hover: hover)': { backgroundColor: inheritFill(theme, true) } };
  return { backgroundColor, '&:hover': hover, ...plainButtonStates(theme, 'solid', { backgroundColor, color: primary }) };
}

/**
 * What MUI fills a contained button with, for a word its host puts in it (a glyph in `Text`): `main` at rest, `dark`
 * under a pointer that hovers. No ink reads on both steps of every role, and a fill moved to keep the glyph's would
 * take the label MUI writes under what it reads there, so the glyph's ink follows the fill. The grey MUI paints for
 * `inherit` is in no role: `inheritFill` names it, and the glyph is calculated on it too (FUT-8231).
 */
function useFill({ variant, color, disabled }: Required<Pick<HeaderButtonProps, 'variant' | 'color'>> & Pick<HeaderButtonProps, 'disabled'>) {
  const theme = useTheme();
  const [hovered, setHovered] = React.useState(false);
  // A disabled button hears no pointer leave it.
  if (hovered && disabled) setHovered(false);
  const step = hovered ? 'dark' : 'main';
  const painted = variant === 'contained' && !disabled;
  return {
    fill: painted ? (color === 'inherit' ? inheritFill(theme, hovered) : theme.palette[color][step]) : undefined,
    inherited: color === 'inherit' ? inheritedStyles(theme, painted) : undefined,
    opaque: painted,
    // MUI paints its hover where the device has one, and a tap leaves it on as the browser's own events do.
    onMouseEnter: () => setHovered(window.matchMedia?.('(hover: hover)').matches ?? true),
    onMouseLeave: () => setHovered(false),
  };
}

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
  const { fill, opaque, inherited, ...mouse } = useFill({ variant, color, disabled });
  return (
    <Button
      variant={variant}
      color={color}
      size="medium"
      onClick={onClick}
      {...mouse}
      disableFocusRipple={color === 'inherit'}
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
        // The header-control size, 44 (HEADER_CONTROL): this padding around one line.
        py: HEADER_BUTTON_PADDING_Y_UNITS,
        fontSize: sxRem(HEADER_BUTTON_FONT_SIZE),
        textTransform: 'none',
        ...inherited,
      }}
    >
      <OnFill fill={fill} opaque={opaque}>
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center' }}>
          {icon}
        </Box>
        <Box component="span" sx={{ display: labelDisplay }}>
          {text}
        </Box>
        {endIcon != null && (
          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center' }}>
            {endIcon}
          </Box>
        )}
      </OnFill>
    </Button>
  );
}
