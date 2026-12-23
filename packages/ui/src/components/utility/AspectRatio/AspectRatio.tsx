import Box from '@mui/material/Box/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { isFractionCap, resolveRatio } from './AspectRatio.base';
import type { AspectRatioProps } from './AspectRatio.types';
import { rem } from '../../../tokens/relative';

/**
 * A caller's cap for `sx`: a string as given, a number as design px — except
 * `≤ 1`, which `sx` has always read as a fraction of the parent.
 */
const sxCap = (value: number | string | undefined): string | undefined | ((theme: Theme) => string) =>
  typeof value === 'number'
    ? (theme) => (isFractionCap(value) ? `${value * 100}%` : rem(theme, value))
    : value;

export const AspectRatio: React.FC<AspectRatioProps> = ({
  children,
  variant = '16:9',
  ratio,
  maxWidth,
  maxHeight,
  dataTestId,
  sx,
  ...props
}) => {
  const aspectRatio = resolveRatio(variant, ratio);

  return (
    <Box
      data-testid={dataTestId}
      sx={{
        position: 'relative',
        width: '100%',
        maxWidth: sxCap(maxWidth),
        maxHeight: sxCap(maxHeight),
        ...sx,
      }}
      {...props}
    >
      <Box
        sx={{
          width: '100%',
          paddingTop: `${(1 / aspectRatio) * 100}%`,
          position: 'relative',
        }}
      >
        <Box
          sx={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  );
};
