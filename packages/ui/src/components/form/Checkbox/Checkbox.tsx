import MuiCheckbox from '@mui/material/Checkbox/index.js';
import CircularProgress from '@mui/material/CircularProgress/index.js';
import FormControlLabel from '@mui/material/FormControlLabel/index.js';
import FormHelperText from '@mui/material/FormHelperText/index.js';
import { keyframes, styled, useTheme } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { makeTestId, resolveCheckboxProps } from './Checkbox.helpers';
import {
  CHECKBOX_FOCUS_RING,
  CHECKBOX_GLOW,
  CHECKBOX_HELPER,
  CHECKBOX_LABEL,
  CHECKBOX_PULSE,
  CHECKBOX_SPINNER,
  CHECKBOX_TRANSITION_MS,
  CHECKBOX_VARIANT,
  resolveCheckboxSize,
} from './Checkbox.metrics';
import type { CheckboxProps } from './Checkbox.types';
import { splitTestId } from '../../../platform/test-id';
import { type ChoiceColours, choiceColours, choiceHalo, type ChoiceHalo } from '../../../tokens/choice-paint';
import { type ControlWord, controlWord } from '../../../tokens/control-word';
import { rem, sxRem } from '../../../tokens/relative';

const coloursOf = (theme: Theme): ChoiceColours => choiceColours(theme, theme.palette.primary);

/** The two halos, in the host's `uiInk.effectGlow`. Read here, not through `uiInk(theme)`: that one loads every named set with a checkbox. */
const haloOf = (theme: Theme): ChoiceHalo => choiceHalo(theme, theme.uiInk?.effectGlow?.muiBlue);

const pulse = (theme: Theme, ink: ChoiceHalo['pulse']) => keyframes`
  0% {
    box-shadow: 0 0 0 0 ${ink.from};
  }
  70% {
    box-shadow: 0 0 0 ${rem(theme, CHECKBOX_PULSE.spread)} ${ink.to};
  }
  100% {
    box-shadow: 0 0 0 0 ${ink.to};
  }
`;

const glow = (theme: Theme, ink: ChoiceHalo['glow']) => keyframes`
  0%, 100% {
    box-shadow: 0 0 ${rem(theme, CHECKBOX_GLOW.blur.from)} ${ink.from};
  }
  50% {
    box-shadow: 0 0 ${rem(theme, CHECKBOX_GLOW.blur.to)} ${ink.to};
  }
`;

/** A variant's corner: a design-px number through the type scale, a percentage as it is. */
const cornerOf = (theme: Theme, radius: number | string | undefined): string | undefined =>
  typeof radius === 'number' ? rem(theme, radius) : radius;

/** The mark in each state, over every wash: MUI lays its ripple on top, and in the mark's own ink. */
const markSx = (theme: Theme): CSSObject => {
  const { on, un, off, hover, ripple, ring } = coloursOf(theme);
  return {
    '&&': {
      color: un.rest,
      '& .MuiSvgIcon-root': { position: 'relative', zIndex: 1 },
      '& .MuiTouchRipple-root': { color: ripple },
      '&:hover': { backgroundColor: hover },
      '&:hover, &:active, &.Mui-focusVisible': { color: un.touched },
      '&.Mui-focusVisible': { outline: `${rem(theme, CHECKBOX_FOCUS_RING)} solid ${ring}`, outlineOffset: rem(theme, -CHECKBOX_FOCUS_RING) },
      '&.Mui-checked, &.MuiCheckbox-indeterminate': {
        color: on.rest,
        '&:hover, &:active, &.Mui-focusVisible': { color: on.touched },
      },
      '&&.Mui-disabled': { color: off },
    },
  };
};

const StyledCheckbox = styled(MuiCheckbox, {
  shouldForwardProp: (prop) => !['customVariant', 'ripple', 'glow', 'pulse'].includes(prop as string),
})<{ 
  customVariant?: CheckboxProps['variant'];
  ripple?: boolean;
  glow?: boolean;
  pulse?: boolean;
}>(
  ({ theme, customVariant, ripple, glow: glowProp, pulse: pulseProp }) => ({
    ...(customVariant === 'rounded' && {
      '& .MuiSvgIcon-root': {
        borderRadius: cornerOf(theme, CHECKBOX_VARIANT.rounded.radius),
      },
    }),
    
    ...(customVariant === 'toggle' && {
      '& .MuiSvgIcon-root': {
        borderRadius: cornerOf(theme, CHECKBOX_VARIANT.toggle.radius),
        transform: `scale(${CHECKBOX_VARIANT.toggle.scale})`,
      },
    }),
    
    '&.MuiCheckbox-root': {
      transition: `all ${CHECKBOX_TRANSITION_MS / 1000}s ease`,
      ...(ripple === false && {
        '& .MuiTouchRipple-root': {
          display: 'none',
        },
      }),
      ...(glowProp && {
        animation: `${glow(theme, haloOf(theme).glow)} ${CHECKBOX_GLOW.ms / 1000}s ease-in-out infinite`,
      }),
      ...(pulseProp && {
        animation: `${pulse(theme, haloOf(theme).pulse)} ${CHECKBOX_PULSE.ms / 1000}s infinite`,
      }),
    },
    ...markSx(theme),
  })
);

/** A word round the box: over its halo, where it has one, and held on what that halo makes of the ground. */
const wordSx = (theme: Theme, word: ControlWord, halo?: boolean): CSSObject => ({
  color: controlWord(theme, word, halo ? haloOf(theme).beside : undefined),
  ...(halo && { position: 'relative' }),
});

const StyledFormControlLabel = styled(FormControlLabel, {
  shouldForwardProp: (prop) => !['error', 'halo'].includes(prop as string),
})<{ error?: boolean; halo?: boolean }>(
  ({ theme, error, halo }) => ({
    marginLeft: rem(theme, CHECKBOX_LABEL.marginLeft),
    '& .MuiFormControlLabel-label': {
      ...wordSx(theme, error ? 'error' : 'primary', halo),
      fontSize: rem(theme, CHECKBOX_LABEL.fontSize),
      '&.Mui-disabled': { color: (halo ? haloOf(theme) : coloursOf(theme)).off },
    },
  })
);

const StyledFormHelperText = styled(FormHelperText, {
  shouldForwardProp: (prop) => prop !== 'halo',
})<{ halo?: boolean }>(({ theme, error, halo }) => ({
  marginLeft: theme.spacing(CHECKBOX_HELPER.marginLeftUnits),
  marginTop: theme.spacing(CHECKBOX_HELPER.marginTopUnits),
  '&, &.Mui-error': wordSx(theme, error ? 'error' : 'secondary', halo),
}));

export const Checkbox = React.forwardRef<HTMLButtonElement, CheckboxProps>(
  (rawProps, ref) => {
    const {
      variant,
      label,
      error,
      helperText,
      loading,
      ripple,
      glow,
      pulse,
      disabled,
      size,
      ...others
    } = resolveCheckboxProps(rawProps);
    const theme = useTheme();
    const isDisabled = disabled || loading;
    const { testId: dataTestId, rest: props } = splitTestId(others);
    const testId = makeTestId(dataTestId);

    const checkbox = (
      <div style={{ position: 'relative', display: 'inline-flex' }}>
        <StyledCheckbox
          ref={ref}
          customVariant={variant}
          ripple={ripple}
          glow={glow}
          pulse={pulse}
          disableFocusRipple
          disabled={isDisabled}
          size={resolveCheckboxSize(size)}
          data-testid={dataTestId || 'checkbox'}
          {...props}
        />
        {loading && (
          <CircularProgress
            size={rem(theme, CHECKBOX_SPINNER.size)}
            sx={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              marginTop: sxRem(CHECKBOX_SPINNER.offset),
              marginLeft: sxRem(CHECKBOX_SPINNER.offset),
              color: coloursOf(theme).spinner,
            }}
          />
        )}
      </div>
    );
    
    if (label) {
      return (
        <div data-testid={testId('container')}>
          <StyledFormControlLabel
            control={checkbox}
            label={label}
            error={error}
            halo={glow || pulse}
            disabled={isDisabled}
          />
          {helperText && (
            <StyledFormHelperText 
              error={error}
              halo={glow || pulse}
              data-testid={testId('helper')}
            >
              {helperText}
            </StyledFormHelperText>
          )}
        </div>
      );
    }
    
    return checkbox;
  }
);

Checkbox.displayName = 'Checkbox';
