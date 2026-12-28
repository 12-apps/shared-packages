import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Avatar } from '../../components/data-display/Avatar/Avatar';
import { Heading } from '../../components/typography/Heading/Heading';
import { Paragraph } from '../../components/typography/Paragraph/Paragraph';
import { createTheme, ThemeProvider } from '../../mui/styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { inkFor, wordOf } from '../ink-for';
import { createUiTheme } from '../theme';

const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ palette: { primary: '#0f766e', secondary: '#7e22ce' } })));
const { palette } = theme;
const ROLES = { primary: palette.primary, secondary: palette.secondary, success: palette.success, warning: palette.warning, info: palette.info, danger: palette.error };

describe('each colour name draws its own role (FUT-8028)', () => {
  it.each(Object.keys(ROLES) as (keyof typeof ROLES)[])('%s, as a Heading and as a Paragraph', (color) => {
    render(
      <ThemeProvider theme={theme}>
        <Heading level={2} color={color}>Heading</Heading>
        <Paragraph color={color}>Paragraph</Paragraph>
      </ThemeProvider>,
    );
    const word = inkFor(theme, wordOf(ROLES[color]));
    expect(screen.getByText('Heading')).toHaveStyle({ color: word });
    expect(screen.getByText('Paragraph')).toHaveStyle({ color: word });
  });

  it('a name the Paragraph does not know reads in the ink of the theme', () => {
    render(
      <ThemeProvider theme={theme}>
        <Paragraph {...{ color: 'unknown' as 'primary' }}>Unknown</Paragraph>
      </ThemeProvider>,
    );
    expect(screen.getByText('Unknown')).toHaveStyle({ color: inkFor(theme, { ink: palette.text.primary }) });
  });

  it.each(['primary', 'secondary'] as const)('%s, as the fill of an Avatar', (color) => {
    render(
      <ThemeProvider theme={theme}>
        <Avatar color={color} fallback="AB" dataTestId="avatar" />
      </ThemeProvider>,
    );
    const painted = [screen.getByTestId('avatar'), ...screen.getByTestId('avatar').querySelectorAll('*')].map((el) => getComputedStyle(el).backgroundColor);
    const { r, g, b } = { primary: { r: 15, g: 118, b: 110 }, secondary: { r: 126, g: 34, b: 206 } }[color];
    expect(painted).toContain(`rgb(${r}, ${g}, ${b})`);
  });
});
