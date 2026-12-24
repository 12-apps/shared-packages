import Paper from '@mui/material/Paper/index.js';
import * as React from 'react';

/** How a panel sits among its siblings: alone, with room under it, or sharing a row's width. */
export type StoryPanelFit = 'alone' | 'spaced' | 'grow';

export interface StoryPanelProps {
  title: string;
  fit?: StoryPanelFit;
  children: React.ReactNode;
}

const FIT_SX = { alone: { p: 3 }, spaced: { p: 3, mb: 3 }, grow: { p: 3, flex: 1 } } as const;

/**
 * One titled example in the WorkflowStep stories: MUI's raised paper and an
 * `h3`, the markup these stories always drew on the web. The native Storybook
 * takes `story-panel.native.tsx`, which paints the theme's own paper.
 */
export function StoryPanel({ title, fit = 'alone', children }: StoryPanelProps): React.JSX.Element {
  return (
    <Paper elevation={1} sx={FIT_SX[fit]}>
      <h3>{title}</h3>
      {children}
    </Paper>
  );
}
