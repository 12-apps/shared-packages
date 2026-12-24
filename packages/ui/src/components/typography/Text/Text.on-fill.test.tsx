/**
 * A PLAIN `Text` IN A FILLED BUTTON OR BADGE WRITES IN THE FILL'S INK (FUT-8028).
 * It kept the page's while the theme darkened the fill: 4.15 at rest, 3.17 hovered.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { createPortal } from 'react-dom';
import { beforeAll, describe, expect, it } from 'vitest';

import { Text } from './Text';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { OnPageTheme } from '../../../provider/PageTheme';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { blend, decomposeColor, getContrastRatio } from '../../../tokens/color';
import { declaredPair } from '../../../tokens/declared-role';
import { createUiTheme } from '../../../tokens/theme';
import { Badge } from '../../data-display/Badge/Badge';
import { Button } from '../../form/Button/Button';
import { Box } from '../../layout/Box/Box';
import { Card } from '../../layout/Card/Card';

const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ palette: { primary: '#0E9F6E' } })));
const show = (node: React.ReactNode) => render(<ThemeProvider theme={theme}>{node}</ThemeProvider>);
/** jsdom leaves `inherit` as written, so it is followed up here. */
const seen = (node: Element): string => {
  const { color } = getComputedStyle(node);
  return color === 'inherit' && node.parentElement ? seen(node.parentElement) : color;
};
const inkOf = (id: string) => seen(screen.getByTestId(id));
const pageInk = () => {
  const { unmount } = show(<Text data-testid="page">a</Text>);
  const ink = inkOf('page');
  unmount();
  return ink;
};

// jsdom cascades by document order, not specificity: the Text's own rule is written first, as the browser weighs it.
beforeAll(() => {
  pageInk();
  const { error, success, warning, primary } = theme.palette;
  [error, success, warning, primary].forEach(({ main }) => show(<OnPageTheme paper={false} fill={main}><Text>a</Text></OnPageTheme>).unmount());
});

describe('a Text in a filled Button', () => {
  it.each(['solid', 'gradient'] as const)('%s: takes the button\'s ink, which holds on its fill', (variant) => {
    show(<Button variant={variant} data-testid="button"><Text data-testid="text">Salvar</Text></Button>);
    expect(inkOf('text')).toBe(inkOf('button'));
    expect(getContrastRatio(inkOf('text'), theme.palette.primary.main)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['outline', 'ghost', 'text', 'glass'] as const)('%s: keeps the page\'s', (variant) => {
    const page = pageInk();
    show(<Button variant={variant}><Text data-testid="text">Salvar</Text></Button>);
    expect(inkOf('text')).toBe(page);
  });

  it('keeps a colour the caller states, and the page\'s ink in what a portal opens', () => {
    const page = pageInk();
    show(
      <Button variant="solid">
        <Text data-testid="own" color="danger">!</Text>
        <Text data-testid="inline" style={{ color: 'rgb(1, 2, 3)' }}>!</Text>
        {createPortal(<Text data-testid="away">a</Text>, document.body)}
      </Button>,
    );
    expect(inkOf('own')).not.toBe(inkOf('away'));
    expect(inkOf('inline')).toBe('rgb(1, 2, 3)');
    expect(inkOf('away')).toBe(page);
  });
});

describe('a Text in the bubble of a Badge', () => {
  it.each(['default', 'count', 'gradient', 'destructive', 'success', 'warning'] as const)(
    '%s: takes the bubble\'s ink, and the child it hangs on keeps the page\'s',
    (variant) => {
      const page = pageInk();
      show(
        <Badge variant={variant} content={<Text data-testid="text">9</Text>} badgeContent={<Text data-testid="text">9</Text>}>
          <Text data-testid="anchor">Pedidos</Text>
        </Badge>,
      );
      const bubble = screen.getByTestId('text').closest('.MuiBadge-badge') as Element;
      expect(inkOf('text')).toBe(seen(bubble));
      expect(inkOf('anchor')).toBe(page);
    },
  );

  it.each(['outline', 'secondary', 'glass'] as const)('%s: keeps the page\'s, and inside a filled Button reads on the fill behind it', (variant) => {
    const page = pageInk();
    const { unmount } = show(<Badge variant={variant} content={<Text data-testid="text">9</Text>}>a</Badge>);
    expect(inkOf('text')).toBe(page);
    unmount();
    show(
      <Button variant="solid" color="danger" data-testid="button">
        <Badge variant={variant} content={<Text data-testid="text">9</Text>}><Text data-testid="anchor">a</Text></Badge>
      </Button>,
    );
    const painted = (node: Element) => getComputedStyle(node).backgroundColor;
    const behind = painted(screen.getByTestId('button'));
    const [r = 0, g = 0, b = 0, wash = 1] = decomposeColor(painted(screen.getByTestId('text').closest('.MuiBadge-badge') as Element)).values;
    const ground = blend(behind, `rgb(${r}, ${g}, ${b})`, wash);
    expect(exactSeen(inkOf('text'), ground)).toBeGreaterThanOrEqual(4.5);
    expect(inkOf('anchor')).not.toBe(page);
  });
});

describe.each(['light', 'dark'] as const)('ink="onFill" on a filled Box, %s', (mode) => {
  const ui = createUiTheme({ mode });
  it.each(['primary', 'success', 'warning', 'info', 'danger'] as const)('%s: a gradient Card reads as the page does', (role) => {
    const node = <Box bg={role} dataTestId="box"><Text color={role} ink="onFill" data-testid="text">12</Text></Box>;
    const read = (tree: React.ReactNode) => {
      const { unmount } = render(<ThemeProvider theme={createTheme(muiThemeOptionsFrom(ui))}>{tree}</ThemeProvider>);
      const ratio = getContrastRatio(inkOf('text'), getComputedStyle(screen.getByTestId('box')).backgroundColor);
      unmount();
      return ratio;
    };
    const typed = declaredPair(ui.palette[role]);
    expect(read(node)).toBeGreaterThanOrEqual(ui.contrast.text);
    expect(read(<Card variant="gradient">{node}</Card>)).toBeGreaterThanOrEqual(getContrastRatio(typed.contrastText, typed.main));
  });
});

describe('ink="onFill" in a filled Button on a gradient Card', () => {
  it.each(['light', 'dark'] as const)('%s: takes the ink held on the button\'s own fill, and keeps the role\'s in a disabled one', (mode) => {
    const page = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
    const label = (id: string) => <Text color="primary" ink="onFill" data-testid={id}>12</Text>;
    render(
      <ThemeProvider theme={page}>
        <Card variant="gradient">
          <Button variant="solid" data-testid="button">{label('text')}</Button>
          <Button variant="solid" disabled data-testid="off">{label('muted')}</Button>
        </Card>
      </ThemeProvider>,
    );
    expect(inkOf('text')).toBe(inkOf('button'));
    expect(getContrastRatio(inkOf('text'), getComputedStyle(screen.getByTestId('button')).backgroundColor)).toBeGreaterThanOrEqual(4.5);
    expect(inkOf('muted')).not.toBe(inkOf('off'));
  });
});
