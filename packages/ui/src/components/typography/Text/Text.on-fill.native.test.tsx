/** The native half of `Text.on-fill.test.tsx`: React Native inherits no colour, so the `Text` is handed the fill's (FUT-8028). */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Text } from './Text.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { getContrastRatio, hexToRgb } from '../../../tokens/color';
import { declaredPair } from '../../../tokens/declared-role';
import { solidRole } from '../../../tokens/palette-role';
import { createUiTheme } from '../../../tokens/theme';
import { Badge } from '../../data-display/Badge/Badge.native';
import { Button } from '../../form/Button/Button.native';
import { Dialog } from '../../feedback/Dialog/Dialog.native';
import { Box } from '../../layout/Box/Box.native';
import { Card } from '../../layout/Card/Card.native';

const theme = createUiTheme({ palette: { primary: '#1565c0' } });
const show = (node: React.ReactNode) => render(<UiProvider theme={theme}>{node}</UiProvider>);
const inkOf = (id: string) => screen.getByTestId(id).style.color;
const page = () => {
  const { unmount } = show(<Text testID="page">a</Text>);
  const ink = inkOf('page');
  unmount();
  return ink;
};

describe('a Text in a filled Button (native)', () => {
  it.each(['solid', 'gradient'] as const)('%s: takes an ink that holds on the fill', (variant) => {
    const own = page();
    show(<Button variant={variant}><Text testID="text">Salvar</Text></Button>);
    expect(inkOf('text')).not.toBe(own);
    expect(getContrastRatio(inkOf('text'), theme.palette.primary.main)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the page\'s in an outline one and in the dialog a child opens, and holds a colour the caller states on the fill', () => {
    const own = page();
    show(
      <>
        <Button variant="outline"><Text testID="outline">a</Text></Button>
        <Button variant="solid">
          <Text testID="own" color="danger">!</Text>
          <Dialog open title="a"><Text testID="away">a</Text></Dialog>
        </Button>
      </>,
    );
    expect(inkOf('outline')).toBe(own);
    expect(inkOf('away')).toBe(own);
    expect(getContrastRatio(inkOf('own'), solidRole(theme, theme.palette.primary).main)).toBeGreaterThanOrEqual(4.48);
    expect(getContrastRatio(inkOf('own'), theme.palette.danger.main)).toBeLessThan(getContrastRatio('#fff', theme.palette.danger.main));
  });
});

describe('a Text in the bubble of a Badge (native)', () => {
  it.each([
    ['default', 'primary'],
    ['count', 'primary'],
    ['gradient', 'primary'],
    ['destructive', 'danger'],
    ['success', 'success'],
    ['warning', 'warning'],
  ] as const)('%s: takes the fill\'s ink, the anchored child keeps the page\'s', (variant, role) => {
    const own = page();
    show(
      <Badge variant={variant} content={<Text testID="text">9</Text>} badgeContent={<Text testID="text">9</Text>}>
        <Text testID="anchor">Pedidos</Text>
      </Badge>,
    );
    expect(inkOf('anchor')).toBe(own);
    const { contrastText: ink } = solidRole(theme, theme.palette[role]);
    expect(inkOf('text')).toBe(ink.startsWith('#') ? hexToRgb(ink) : ink);
  });
});

describe.each(['light', 'dark'] as const)('ink="onFill" on a filled Box, %s (native)', (mode) => {
  const ui = createUiTheme({ mode });
  it.each(['primary', 'success', 'warning', 'info', 'danger'] as const)('%s: a gradient Card reads as the page does', (role) => {
    const node = <Box bg={role} testID="box"><Text color={role} ink="onFill" testID="text">12</Text></Box>;
    const read = (tree: React.ReactNode) => {
      const { unmount } = render(<UiProvider theme={ui}>{tree}</UiProvider>);
      const ratio = getContrastRatio(inkOf('text'), getComputedStyle(screen.getByTestId('box')).backgroundColor);
      unmount();
      return ratio;
    };
    const typed = declaredPair(ui.palette[role]);
    expect(read(node)).toBeGreaterThanOrEqual(ui.contrast.text);
    expect(read(<Card variant="gradient">{node}</Card>)).toBeGreaterThanOrEqual(getContrastRatio(typed.contrastText, typed.main));
  });
});

it.each(['light', 'dark'] as const)('ink="onFill" in a filled Button on a gradient Card, %s (native): takes the ink held on the button\'s fill', (mode) => {
  const ui = createUiTheme({ mode });
  render(
    <UiProvider theme={ui}>
      <Card variant="gradient"><Button variant="solid" testID="button"><Text color="primary" ink="onFill" testID="text">12</Text></Button></Card>
    </UiProvider>,
  );
  expect(getContrastRatio(inkOf('text'), getComputedStyle(screen.getByTestId('button')).backgroundColor)).toBeGreaterThanOrEqual(4.5);
});
