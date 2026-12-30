import SecurityIcon from '@mui/icons-material/Security';
import SuccessIcon from '@mui/icons-material/CheckCircle';
import WarningIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box/index.js';
import Typography from '@mui/material/Typography/index.js';
import React from 'react';

import { meterPaints } from './PasswordStrength.look';
import { strengthGlyph } from './PasswordStrength.metrics';
import { roleWordOnPaint } from '../../../tokens/painted-ground';

const STRENGTH_ICONS = { Warning: WarningIcon, Security: SecurityIcon, CheckCircle: SuccessIcon };

export const getStrengthIcon = (strength: number) => {
  const StrengthIcon = STRENGTH_ICONS[strengthGlyph(strength)];
  return <StrengthIcon />;
};

// Rendered by PasswordStrength; depends on nothing styled, so it lives beside
// the pure helpers rather than in the component file. `forwardRef` because it
// is `Fade`'s child, and Fade reads `scrollTop` off the node it is handed.
// Only the ref: Fade's injected `style` (opacity/visibility) is still dropped.
export const SuggestionsList = React.forwardRef<
  HTMLDivElement,
  { suggestions: string[]; heading: string }
>(({ suggestions, heading }, ref) => (
  <Box ref={ref}>
    <Typography variant="caption" color="text.secondary" fontWeight="medium">
      {heading}
    </Typography>
    <Box sx={{ mt: 1 }}>
      {suggestions.map((tip) => (
        <Typography key={tip} variant="caption" display="block" sx={{ ml: 2, color: (theme) => roleWordOnPaint(theme, theme.palette.warning, meterPaints(theme)) }}>
          • {tip}
        </Typography>
      ))}
    </Box>
  </Box>
));
SuggestionsList.displayName = 'SuggestionsList';
