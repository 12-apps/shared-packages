import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { alarmLook, closeLook, countLook } from './Tabs.inks';
import { Tabs } from './Tabs.native';
import { tabsPaint } from './Tabs.paint.native';
import type { TabItem, TabsProps } from './Tabs.types.native';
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
  const { danger } = theme.palette;
  /** The first tab as `draw` leaves it: selected, and not pressed. */
  const picked = { variant: 'default', selected: true, hot: false } as const;

  it('the badge', () => {
    draw(mode, { badge: 5 });
    const { ground, ink } = alarmLook(theme, danger);
    const text = screen.getByText('5');
    expect(text).toHaveStyle({ color: ink });
    expect(text.parentElement).toHaveStyle({ backgroundColor: ground });
  });

  it.each(['neutral', 'warning', 'danger'] as const)('a %s count', (tone) => {
    draw(mode, { count: { value: 7, tone } });
    const { ground, ink } = countLook(theme, tone, danger, picked, true);
    const text = screen.getByText('7');
    expect(text).toHaveStyle({ color: ink });
    expect(text.parentElement).toHaveStyle({ backgroundColor: ground });
  });

  it('a count with no tone is neutral', () => {
    draw(mode, { count: { value: 7 } });
    expect(screen.getByText('7').parentElement).toHaveStyle({ backgroundColor: countLook(theme, 'neutral', danger, picked, true).ground });
  });

  it.each(['default', 'underline', 'enclosed'] as const)('the close glyph on a selected %s tab, which is no solid fill', (variant) => {
    draw(mode, { closable: true }, { variant });
    expect(glyphInk()).toBe(theme.palette.action.active);
  });

  it('a pressed close button, its ground and its glyph', async () => {
    draw(mode, { closable: true });
    const { ground, ink } = closeLook(theme, danger, picked).hot;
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
    await waitFor(() => expect(screen.getByText('Itens')).toHaveStyle({ color: theme.palette.primary.ink }));
  });

  it('the ink of a disabled tab', () => {
    draw(mode, { disabled: true }, { value: 'b' });
    expect(screen.getByText('Itens')).toHaveStyle({ color: theme.palette.text.disabled });
  });
});
