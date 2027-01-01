import Box from '@mui/material/Box/index.js';
import CircularProgress from '@mui/material/CircularProgress/index.js';
import Fade from '@mui/material/Fade/index.js';
import { styled, useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { PANEL_LOADING } from './Tabs.metrics';
import type { TabPanelProps } from './Tabs.types';
import { rem } from '../../../tokens/relative';
import { markHere } from '../../../tokens/words-on-fill';

const TabPanel = styled(Box, {
  shouldForwardProp: (prop) => !['animate', 'persist'].includes(prop as string),
})<{ animate?: boolean; persist?: boolean }>(({ animate, persist }) => ({
  width: '100%',

  ...(animate && {
    transition: 'all 0.3s ease-in-out',
  }),

  ...(persist && {
    '&[hidden]': {
      display: 'none !important',
    },
  }),
}));

const LoadingContainer = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: rem(theme, PANEL_LOADING.minHeight),
  color: theme.palette.text.secondary,
}));

/** The fallback spinner — a component so it can read the theme its size scales with. */
const PanelSpinner: React.FC = () => {
  const theme = useTheme();
  return <CircularProgress size={rem(theme, PANEL_LOADING.spinner)} sx={{ color: markHere(theme, theme.palette.primary) }} />;
};

// A loading panel shows the caller's placeholder, or a spinner if there isn't one.
const panelContent = (
  loading: boolean,
  loadingComponent: React.ReactNode,
  children: React.ReactNode,
): React.ReactNode => {
  if (!loading) return children;

  return (
    loadingComponent || (
      <LoadingContainer>
        <PanelSpinner />
      </LoadingContainer>
    )
  );
};

const panelTestId = (dataTestId: string | undefined, index: number): string =>
  dataTestId ? `${dataTestId}-panel-${index}` : `tabs-panel-${index}`;

export const CustomTabPanel: React.FC<TabPanelProps & { dataTestId?: string; index: number }> = ({
  children,
  id,
  value,
  animate = false,
  animationDuration = 300,
  persist = false,
  loading = false,
  loadingComponent,
  className,
  dataTestId,
  index,
  ...props
}) => {
  const isActive = value === id;
  const shouldRender = isActive || persist;

  if (!shouldRender) {
    return null;
  }

  const content = panelContent(loading, loadingComponent, children);
  const testId = panelTestId(dataTestId, index);

  const panel = (
    <TabPanel
      role="tabpanel"
      hidden={!isActive}
      id={`tabpanel-${id}`}
      aria-labelledby={`tab-${id}`}
      animate={animate}
      persist={persist}
      className={className}
      data-testid={testId}
      {...props}
    >
      {content}
    </TabPanel>
  );

  // The animated and plain panels are the same element; only the Fade wrapper
  // differs.
  if (!animate) return panel;

  return (
    <Fade in={isActive} timeout={animationDuration}>
      {panel}
    </Fade>
  );
};
