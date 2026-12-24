import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import Svg from 'react-native-svg';
import { describe, expect, it } from 'vitest';

import { Tabs } from './Tabs.native';
import { closeLook, countLook, solidLook, tabsPaint } from './Tabs.paint.native';
import type { TabItem, TabsProps } from './Tabs.types.native';
import { Card } from '../../layout/Card/Card.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

/**
 * The paint functions have their own tests, for the colours; these say the
 * drawn strip uses them, on the state each part is really in.
 */
type Mode = 'light' | 'dark';

const draw = (mode: Mode, item: Partial<TabItem>, props: Partial<TabsProps> = {}): void => {
  const items: TabItem[] = [
    { id: 'a', label: 'Itens', content: null, ...item },
    { id: 'b', label: 'Notas', content: null },
  ];
  render(
    <UiProvider theme={createUiTheme({ mode })}>
      <Tabs closeTabLabel="Fechar" value="a" onChange={() => {}} items={items} dataTestId="strip" {...props} />
    </UiProvider>,
  );
};

const firstTab = (): HTMLElement => screen.getByTestId('strip-tab-0');
const closeButton = (): HTMLElement => screen.getByRole('button', { name: 'Fechar' });
const glyphInk = (): string | null | undefined => closeButton().querySelector('path')?.getAttribute('fill');

/** The paint of a horizontal strip with only `variant` said. */
const paintOf = (mode: Mode, variant: 'default' | 'underline' | 'pills' | 'enclosed') =>
  tabsPaint(createUiTheme({ mode }), {
    variant,
    size: 'md',
    density: 'normal',
    color: 'primary',
    orientation: 'horizontal',
    scrollable: false,
    centered: false,
    viewportWidth: undefined,
  });

describe.each(['light', 'dark'] as const)('Tabs (native): the drawn colours, %s', (mode) => {
  const theme = createUiTheme({ mode });

  it('the badge', () => {
    draw(mode, { badge: 5 });
    const { ground, ink } = solidLook(theme, theme.palette.danger);
    const text = screen.getByText('5');
    expect(text).toHaveStyle({ color: ink });
    expect(text.parentElement).toHaveStyle({ backgroundColor: ground });
  });

  it.each(['neutral', 'warning', 'danger'] as const)('a %s count', (tone) => {
    draw(mode, { count: { value: 7, tone } });
    const { ground, ink } = countLook(theme, tone);
    const text = screen.getByText('7');
    expect(text).toHaveStyle({ color: ink });
    expect(text.parentElement).toHaveStyle({ backgroundColor: ground });
  });

  it('a count with no tone is neutral', () => {
    draw(mode, { count: { value: 7 } });
    expect(screen.getByText('7').parentElement).toHaveStyle({ backgroundColor: countLook(theme, 'neutral').ground });
  });

  it.each(['default', 'underline', 'enclosed'] as const)('the close glyph on a selected %s tab, which is no solid fill', (variant) => {
    draw(mode, { closable: true }, { variant });
    expect(glyphInk()).toBe(theme.palette.action.active);
  });

  it('a pressed close button, its ground and its glyph', async () => {
    draw(mode, { closable: true });
    const { ground, ink } = closeLook(theme, false, true);
    expect(glyphInk()).not.toBe(ink);
    fireEvent.mouseDown(closeButton());
    await waitFor(() => expect(closeButton()).toHaveStyle({ backgroundColor: ground }));
    await waitFor(() => expect(glyphInk()).toBe(ink));
  });

  it.each(['default', 'pills', 'enclosed'] as const)('the ground of a pressed idle %s tab, not the one at rest', async (variant) => {
    draw(mode, {}, { variant, value: 'b' });
    const off = { selected: false, disabled: false, pressed: false };
    const pressed = paintOf(mode, variant).tab({ ...off, pressed: true }).backgroundColor as string;
    expect(pressed).not.toBe(paintOf(mode, variant).tab(off).backgroundColor);
    expect(firstTab()).not.toHaveStyle({ backgroundColor: pressed });
    fireEvent.mouseDown(firstTab());
    await waitFor(() => expect(firstTab()).toHaveStyle({ backgroundColor: pressed }));
  });

  it('the ink of a pressed idle underline tab', async () => {
    draw(mode, {}, { variant: 'underline', value: 'b' });
    expect(screen.getByText('Itens')).toHaveStyle({ color: theme.palette.text.secondary });
    fireEvent.mouseDown(firstTab());
    await waitFor(() => expect(screen.getByText('Itens')).toHaveStyle({ color: theme.palette.primary.main }));
  });

  it('the ink of a disabled tab', () => {
    draw(mode, { disabled: true }, { value: 'b' });
    expect(screen.getByText('Itens')).toHaveStyle({ color: theme.palette.text.disabled });
  });
});

describe.each(['light', 'dark'] as const)('a tab\'s icon on a gradient Card, %s (native)', (mode) => {
  it.each(['default', 'pills', 'underline'] as const)('%s: takes the label\'s ink, open or not', (variant) => {
    const icon = <Svg testID="icon" stroke="currentColor" />;
    const item = { content: null, icon };
    render(
      <UiProvider theme={createUiTheme({ mode, contrast: { text: 7 } })}>
        <Card variant="gradient">
          <Tabs closeTabLabel="Fechar" value="a" onChange={() => {}} variant={variant} items={[{ id: 'a', label: 'Itens', ...item }, { id: 'b', label: 'Notas', ...item }]} />
        </Card>
      </UiProvider>,
    );
    for (const [i, label] of ['Itens', 'Notas'].entries()) {
      const inherited = getComputedStyle(screen.getAllByTestId('icon')[i]?.parentElement as Element).color;
      expect(inherited).toBe(getComputedStyle(screen.getByText(label)).color);
    }
  });
});
