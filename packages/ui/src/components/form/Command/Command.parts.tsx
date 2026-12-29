import Box from '@mui/material/Box/index.js';
import CircularProgress from '@mui/material/CircularProgress/index.js';
import Divider from '@mui/material/Divider/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { commandHairline } from './Command.styles';
import type {
  CommandEmptyProps,
  CommandLoadingProps,
  CommandSeparatorProps,
} from './Command.types';
import { rem } from '../../../tokens/relative';
import { EN_US_UI_LABELS } from '../../../en-US.labels';

/** The ink of a gradient palette; `undefined` on the theme's own paper, where each part keeps its own. */
export const CommandInkContext = React.createContext<string | undefined>(undefined);

export const CommandEmpty: React.FC<CommandEmptyProps> = ({
  message = EN_US_UI_LABELS.command.empty,
  className,
  style,
  dataTestId,
}) => {
  const ink = React.useContext(CommandInkContext);
  return (
    <Box
      className={className}
      data-testid={dataTestId}
      sx={{
        p: 4,
        textAlign: 'center',
        color: ink ?? 'text.secondary',
        ...style,
      }}
    >
      <Typography variant="body2">{message}</Typography>
    </Box>
  );
};

export const CommandLoading: React.FC<CommandLoadingProps> = ({
  message = EN_US_UI_LABELS.command.loading,
  className,
  style,
  dataTestId,
}) => {
  const theme = useTheme();
  const ink = React.useContext(CommandInkContext);
  return (
    <Box
      className={className}
      data-testid={dataTestId}
      sx={{
        p: 4,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 2,
        ...style,
      }}
    >
      <CircularProgress size={rem(theme, 24)} color={ink ? 'inherit' : 'primary'} />
      <Typography variant="body2" color={ink ?? 'text.secondary'}>
        {message}
      </Typography>
    </Box>
  );
};

export const CommandSeparator: React.FC<CommandSeparatorProps> = ({
  className,
  style,
}) => {
  const ink = React.useContext(CommandInkContext);
  return <Divider className={className} sx={{ my: 1, ...(ink && { borderColor: commandHairline(ink) }), ...style }} />;
};
