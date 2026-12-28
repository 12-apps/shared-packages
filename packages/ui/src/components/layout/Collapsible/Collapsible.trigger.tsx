import Box from '@mui/material/Box/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { triggerStyles } from './Collapsible.helpers';
import type { CollapsibleTriggerProps } from './Collapsible.types';

/**
 * The web's own toggle, in a file with no native twin: the shared stories
 * import it from here, so the native Storybook can run them.
 */
export const CollapsibleTrigger: React.FC<CollapsibleTriggerProps> = ({
  children,
  onClick,
  disabled = false,
  expanded = false,
  className,
  dataTestId,
  ...otherProps
}) => {
  const theme = useTheme();

  return (
    <Box
      component="button"
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      className={className}
      data-testid={dataTestId}
      aria-expanded={expanded}
      aria-disabled={disabled}
      role="button"
      tabIndex={disabled ? -1 : 0}
      data-state={expanded ? 'open' : 'closed'}
      sx={triggerStyles(theme, { disabled, expanded })}
      {...otherProps}
    >
      {children}
    </Box>
  );
};
