import { ThemeContext } from '@emotion/react';
import { createTheme, THEME_ID, ThemeProvider, useTheme, type Theme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { isAsTyped } from '../../../tokens/page-around';
import { Text } from '../../typography/Text/Text';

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

  it.each(['bgcolor', 'backgroundColor'] as const)('calculates an ink on the role a host fills it with through sx %s', (key) => {
    const theme = createTheme({ palette: { mode: 'dark', primary: { main: '#1c2b4a', contrastText: '#ffffff' } } });
    const pale = createTheme({ palette: { primary: { main: '#1c2b4a', contrastText: '#ffffff' } } });
    for (const each of [theme, pale]) {
      const view = render(
        <ThemeProvider theme={each}>
          <Box sx={{ [key]: 'primary.main' }} dataTestId="fill"><Text color="primary" ink="onFill" dataTestId="word">1</Text></Box>
        </ThemeProvider>,
      );
      expect(getComputedStyle(screen.getByTestId('word')).color).toBe('rgb(255, 255, 255)');
      expect(exactSeen(getComputedStyle(screen.getByTestId('word')).color, getComputedStyle(screen.getByTestId('fill')).backgroundColor)).toBeGreaterThanOrEqual(4.5);
      view.unmount();
    }
  });

  it.each([[{ bgcolor: 'text.primary' }], [{ bgcolor: 'primary' }], [{ bgcolor: '#1c2b4a' }], [{ color: 'primary.main' }], [[{ bgcolor: 'primary.main' }]], [() => ({ bgcolor: 'primary.main' })]])('leaves the theme around where sx fills it with no role it can name: %o', (sx) => {
    render(<ThemeProvider theme={mui}><Probe at="around" /><Box sx={sx}><Probe at="sx" /></Box></ThemeProvider>);
    expect(seen.sx?.context).toBe(seen.around?.context);
  });
});
