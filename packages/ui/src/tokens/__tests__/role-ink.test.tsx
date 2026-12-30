import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { FEW_SEEDS } from './any-seed';
import { roleInkCases } from './role-ink.cases';
import { Link } from '../../components/navigation/Link/Link';
import type { NavigationBinding } from '../../components/navigation/Link/Link.types';
import { NavigationProvider } from '../../components/navigation/Link/navigation-context';
import { headingSx } from '../../components/typography/Heading/Heading.styles';
import { Heading } from '../../components/typography/Heading/Heading';
import { Paragraph } from '../../components/typography/Paragraph/Paragraph';
import { Text } from '../../components/typography/Text/Text';
import { inkOf } from '../../components/typography/Text/Text.ink';
import { createTheme, ThemeProvider, type Theme } from '../../mui/styles';
import { muiThemeOptionsFrom, uiThemeFromMui } from '../../provider/mui-bridge';
import { inkFor } from '../ink-for';
import { createUiTheme } from '../theme';

afterEach(cleanup);

roleInkCases('web', (ui) => createTheme(muiThemeOptionsFrom(ui)), (theme: Theme) => {
  const { mode, text, background, primary } = theme.palette;
  return {
    Text: inkOf('primary', 'main', { mode, text, paper: background.paper, page: background.default, role: primary, theme }),
    Heading: headingSx(theme, { customSize: 'h2', customColor: 'primary' } as Parameters<typeof headingSx>[1]).color,
  };
});

const binding: NavigationBinding = {
  useNavigate: () => () => undefined,
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
  useHref: String,
};

const wordsIn = (theme: Theme): string[] => {
  const { container, unmount } = render(
    <ThemeProvider theme={theme}>
      <Text color="primary">a</Text>
      <Text color="danger">b</Text>
      <Text color="secondary">c</Text>
      <Heading color="primary">d</Heading>
      <Paragraph color="success">e</Paragraph>
      <Paragraph color="primary">f</Paragraph>
      <NavigationProvider binding={binding}>
        <Link to="/g">g</Link>
      </NavigationProvider>
    </ThemeProvider>,
  );
  const inks = [...'abcdefg'].map((word) => {
    const node = [...container.querySelectorAll('*')].find((one) => one.children.length === 0 && one.textContent === word);
    return node ? getComputedStyle(node).color : 'not drawn';
  });
  unmount();
  return inks;
};

describe('a bare MUI theme draws the words of the resolved one (FUT-8028)', () => {
  const settings = (['light', 'dark'] as const).flatMap((mode) => FEW_SEEDS.map((seed) => [mode, seed] as const));

  it.each(settings)('%s, %s', (mode, seed) => {
    const resolved = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, palette: { primary: seed } })));
    const { palette } = resolved;
    const main = ({ main: own }: { main: string }): { main: string } => ({ main: own });
    const bare = createTheme({ palette: { mode, background: palette.background, text: palette.text, primary: main(palette.primary), success: main(palette.success), error: main(palette.error) } });
    expect(bare.palette.primary.ink).toBeUndefined();
    expect(wordsIn(bare)).toEqual(wordsIn(resolved));
  });
});

describe('the ink of a role crosses the bridges (FUT-8028)', () => {
  it('into MUI and back, for every role MUI has', () => {
    const ui = createUiTheme({ palette: { primary: '#fdd835', danger: '#ffb3b3' } });
    const theme = createTheme(muiThemeOptionsFrom(ui));
    const back = uiThemeFromMui(theme);
    for (const name of ['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const) expect(back.palette[name].ink, name).toBe(ui.palette[name].ink);
    expect(theme.palette.error.ink).toBe(ui.palette.danger.ink);
  });
});

describe('the ink a role carries is for the page of its theme (FUT-8028)', () => {
  const ui = createUiTheme({ palette: { primary: '#f59e0b' } });
  const request = { ink: '#f59e0b', known: '#000000' };

  it('is drawn there, and a word on a stated ground is calculated on it', () => {
    expect(inkFor(ui, request)).toBe('#000000');
    const inside = { ...ui, grounds: ['#ffffff'] };
    expect(inkFor(inside, request)).toBe(inkFor({ ...inside }, { ink: request.ink }));
    expect(inkFor(inside, request)).not.toBe('#000000');
  });
});
