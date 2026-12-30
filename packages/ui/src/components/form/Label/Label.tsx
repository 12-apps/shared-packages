import Box from '@mui/material/Box/index.js';
import Tooltip from '@mui/material/Tooltip/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme, type CSSObject, type Theme } from '@mui/material/styles/index.js';
import React, { forwardRef } from 'react';

import { withDefaults } from '../../../utils/withDefaults';

import { LABEL_DEFAULTS, LABEL_HELPER } from './Label.metrics';
import { LabelBody } from './Label.parts';
import { labelStyles, markColor, sizeStyles, SR_ONLY_SX, textColor } from './Label.styles';
import type { LabelStyleFlags } from './Label.styles';
import type { LabelProps } from './Label.types';
import { rem } from '../../../tokens/relative';
import { roleWord } from '../../../tokens/role-paint';
import { heldOnFill, wordHere } from '../../../tokens/words-on-fill';

const DEFAULTS = { ...LABEL_DEFAULTS, ripple: false } satisfies Partial<LabelProps>;

type ResolvedProps = LabelProps & Required<Pick<LabelProps, keyof typeof DEFAULTS>>;

/** The line under the label, in the error's ink when the label is in error. */
const helperSx = (theme: Theme, error: boolean | undefined): CSSObject => ({
  display: 'block',
  color: error ? heldOnFill(theme, roleWord(theme.palette.error)) : wordHere(theme, 'secondary'),
  marginTop: theme.spacing(LABEL_HELPER.marginTopUnits),
  fontSize: rem(theme, LABEL_HELPER.fontSize),
});

export const Label = forwardRef<globalThis.HTMLLabelElement, LabelProps>((props, ref) => {
  const {
    children, htmlFor, required, disabled, error, variant, size, color,
    glow, pulse, ripple, loading, className, style, tooltip, helperText,
    asteriskPlacement, icon, iconPosition, onClick, onFocus, onBlur,
    srOnly, weight, transform, align, nowrap, truncate, dataTestId,
    ...rest
  } = withDefaults(props, DEFAULTS) as ResolvedProps;

  const theme = useTheme();

  const flags: LabelStyleFlags = {
    variant, size, color, weight, transform, align,
    error, disabled, glow, pulse, ripple, srOnly, nowrap, truncate,
    clickable: Boolean(onClick),
  };

  const labelContent = (
    <Box
      component="label"
      ref={ref}
      htmlFor={htmlFor}
      onClick={onClick}
      onFocus={onFocus}
      onBlur={onBlur}
      className={className}
      data-testid={dataTestId}
      sx={{ ...labelStyles(theme, flags), ...style }}
      {...rest}
    >
      <LabelBody
        required={required}
        markColor={variant === 'filled' ? 'inherit' : markColor(theme, flags)}
        asteriskPlacement={asteriskPlacement}
        icon={icon}
        iconPosition={iconPosition}
        loading={loading}
        fontSize={sizeStyles(theme, size).fontSize as string}
        color={textColor(theme, flags)}
      >
        {children}
      </LabelBody>
    </Box>
  );

  // A screen-reader-only label is rendered on its own: the tooltip, the styling
  // and the helper text all describe something nothing can see.
  if (srOnly) {
    return (
      <Box component="label" htmlFor={htmlFor} data-testid={dataTestId} sx={SR_ONLY_SX}>
        {children}
      </Box>
    );
  }

  return (
    <>
      {tooltip ? (
        <Tooltip title={tooltip} arrow>
          {labelContent}
        </Tooltip>
      ) : (
        labelContent
      )}

      {helperText && (
        <Typography
          variant="caption"
          sx={helperSx(theme, error)}
        >
          {helperText}
        </Typography>
      )}
    </>
  );
});

Label.displayName = 'Label';
