import Box from '@mui/material/Box/index.js';
import CircularProgress from '@mui/material/CircularProgress/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { LABEL_GAP_UNITS } from './Label.metrics';
import type { LabelProps } from './Label.types';
import { roleWord } from '../../../tokens/role-paint';
import { heldOnFill } from '../../../tokens/words-on-fill';

/** The required marker, on whichever side the caller asked for. On a label's own tint it takes the ink of the words, which is held there. */
export const Asterisk: React.FC<{ placement: NonNullable<LabelProps['asteriskPlacement']>; tinted: boolean }> = ({
  placement,
  tinted,
}) => {
  const theme = useTheme();

  return (
    <Box
      component="span"
      sx={{
        color: tinted ? 'inherit' : heldOnFill(theme, roleWord(theme.palette.error)),
        marginLeft: placement === 'end' ? theme.spacing(LABEL_GAP_UNITS) : 0,
        marginRight: placement === 'start' ? theme.spacing(LABEL_GAP_UNITS) : 0,
      }}
    >
      *
    </Box>
  );
};

export const LabelIcon: React.FC<{ icon: React.ReactNode }> = ({ icon }) => (
  <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', fontSize: 'inherit' }}>
    {icon}
  </Box>
);

/** Sized to the label's own font so it sits on the text baseline. */
export const LabelSpinner: React.FC<{ fontSize?: CSSStyleDeclaration['fontSize']; color: string }> = ({
  fontSize,
  color,
}) => {
  const theme = useTheme();

  return <CircularProgress size={fontSize} sx={{ color, marginLeft: theme.spacing(LABEL_GAP_UNITS) }} />;
};

export interface LabelBodyProps {
  children: React.ReactNode;
  required: boolean;
  /** Whether the label paints a tint of its own under the words. */
  tinted: boolean;
  asteriskPlacement: NonNullable<LabelProps['asteriskPlacement']>;
  icon?: React.ReactNode;
  iconPosition: NonNullable<LabelProps['iconPosition']>;
  loading: boolean;
  fontSize?: string;
  color: string;
}

/**
 * The run inside the label: the required marker and the icon on whichever side
 * each was asked for, the text, and the spinner after it all.
 */
export const LabelBody: React.FC<LabelBodyProps> = ({
  children,
  required,
  tinted,
  asteriskPlacement,
  icon,
  iconPosition,
  loading,
  fontSize,
  color,
}) => (
  <>
    {required && asteriskPlacement === 'start' && <Asterisk placement={asteriskPlacement} tinted={tinted} />}
    {icon && iconPosition === 'start' && <LabelIcon icon={icon} />}
    {children}
    {icon && iconPosition === 'end' && <LabelIcon icon={icon} />}
    {required && asteriskPlacement === 'end' && <Asterisk placement={asteriskPlacement} tinted={tinted} />}
    {loading && <LabelSpinner fontSize={fontSize} color={color} />}
  </>
);
