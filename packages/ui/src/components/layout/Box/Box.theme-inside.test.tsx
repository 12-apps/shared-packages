import { ThemeContext } from '@emotion/react';
import { createTheme, THEME_ID, ThemeProvider, useTheme, type Theme } from '@mui/material/styles/index.js';
import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { isAsTyped } from '../../../tokens/page-around';

/** The theme a painted Box gives its content, where the host has more than one (FUT-8230). */
describe('Box: the theme inside', () => {
  const mui = createTheme();
  const seen: Record<string, { context: object; theme: Theme }> = {};
  const Probe = ({ at }: { at: string }) => {
    seen[at] = { context: React.useContext(ThemeContext), theme: useTheme() };
    return null;
  };

  it('keeps another library\'s theme beside a scoped one, and hands a plain Box the very same context', () => {
    render(
      <ThemeContext.Provider value={{ other: 'library', [THEME_ID]: mui }}>
        <Probe at="outside" />
        <Box bg="paper"><Probe at="paper" /></Box>
        <Box bg="inverse">
          <Probe at="band" />
          <Box p={1}><Probe at="nested" /></Box>
          <Box bg="paper"><Probe at="back" /></Box>
        </Box>
      </ThemeContext.Provider>,
    );
    expect(seen.paper?.context).toBe(seen.outside?.context);
    expect(seen.band?.context).toHaveProperty('other', 'library');
    expect(isAsTyped(seen.band?.theme as Theme)).toBe(true);
    expect(seen.nested?.context).toBe(seen.band?.context);
    expect(seen.back?.context).toHaveProperty('other', 'library');
    expect(seen.back?.theme).toBe(mui);
  });

  it('keeps every key a host writes over the theme inside a filled Box', () => {
    const marked = (outer: Theme) => ({ ...outer, marker: 'X', contrast: { text: 7 } });
    render(
      <ThemeProvider theme={mui}>
        <Box bg="inverse">
          <ThemeProvider theme={marked}>
            <Box bg="paper"><Probe at="paper" /></Box>
            <Box bg="primary"><Probe at="primary" /></Box>
          </ThemeProvider>
        </Box>
      </ThemeProvider>,
    );
    for (const at of ['paper', 'primary']) expect(seen[at]?.theme, at).toMatchObject({ marker: 'X', contrast: { text: 7 } });
    expect([isAsTyped(seen.paper?.theme as Theme), isAsTyped(seen.primary?.theme as Theme)]).toEqual([false, true]);
  });
});
