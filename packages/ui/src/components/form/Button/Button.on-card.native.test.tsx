/** The native half of `Button.on-card.test.tsx`: pressed, the label read 9.07:1, then 4.12:1 (FUT-8028). */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Button } from './Button.native';
import { PT_BR_SETTING_SWITCH_COPY as COPY } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { isTranslucent } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { Card } from '../../layout/Card/Card.native';
import { SettingGroup } from '../../layout/SettingCard/SettingGroup.native';
import { SettingToggle } from '../../layout/SettingCard/SettingToggle.native';
import { Text } from '../../typography/Text/Text.native';
import { FormHoldProvider, useFormHold } from '../FormHold/FormHold';

const SEEDS = ['rgba(21, 101, 192, 0.6)', 'rgba(233, 30, 99, 0.6)', 'rgba(14, 159, 110, 0.4)'];
const CASES = SEEDS.flatMap((seed) =>
  (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].flatMap((text) => (['solid', 'gradient'] as const).map((variant) => ({ seed, mode, text, variant })))),
);
const fillOf = (): string => getComputedStyle(screen.getByTestId('on-card')).backgroundColor;
const inkOf = (): string => getComputedStyle(screen.getByText('Abrir')).color;

describe('a filled Button of a translucent brand on a gradient Card', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it.each(CASES)('$variant holds $text at rest and pressed, $seed $mode', ({ seed, mode, text, variant }) => {
    const theme = createUiTheme({ mode, contrast: { text }, palette: { primary: seed } });
    render(
      <UiProvider theme={theme}>
        <Card variant="gradient">
          <Button variant={variant} dataTestId="on-card">Abrir</Button>
        </Card>
      </UiProvider>,
    );
    const rest = fillOf();
    expect(isTranslucent(rest), rest).toBe(false);
    expect(exactSeen(inkOf(), rest)).toBeGreaterThanOrEqual(text);

    fireEvent.mouseDown(screen.getByTestId('on-card'));
    act(() => void vi.advanceTimersByTime(300));
    const pressed = fillOf();
    expect(pressed).not.toBe(rest);
    expect(isTranslucent(pressed), pressed).toBe(false);
    expect(exactSeen(inkOf(), pressed)).toBeGreaterThanOrEqual(text);
  });
});

describe('a see-through Button on a gradient Card', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const cases = (['light', 'dark'] as const).flatMap((mode) =>
    (['outline', 'ghost', 'text', 'glass'] as const).flatMap((variant) => (['primary', 'danger', 'neutral'] as const).map((color) => ({ mode, variant, color }))),
  );

  // The brand on the brand: 1.08:1 before the fill was held, 1.00:1 after.
  it.each(cases)('$variant $color writes the card\u2019s ink at rest and pressed, $mode', ({ mode, variant, color }) => {
    render(
      <UiProvider theme={createUiTheme({ mode })}>
        <Card variant="gradient">
          <Text dataTestId="card-text">Total</Text>
          <Button variant={variant} color={color} dataTestId="on-card">Abrir</Button>
        </Card>
      </UiProvider>,
    );
    const card = getComputedStyle(screen.getByTestId('card-text')).color;
    expect(inkOf()).toBe(card);
    fireEvent.mouseDown(screen.getByTestId('on-card'));
    act(() => void vi.advanceTimersByTime(300));
    expect(inkOf()).toBe(card);
  });
});

function Uploading(): null {
  useFormHold('photo', true);
  return null;
}

describe('a Button its form holds, on a gradient Card', () => {
  const cases = (['light', 'dark'] as const).flatMap((mode) => (['solid', 'gradient', 'outline', 'glass'] as const).map((variant) => ({ mode, variant })));

  // It is grey, so the card's white fell to 1.32:1 on it, from 12.75:1.
  it.each(cases)('$variant keeps its icon readable, $mode', ({ mode, variant }) => {
    render(
      <UiProvider theme={createUiTheme({ mode })}>
        <FormHoldProvider>
          <Uploading />
          <Card variant="gradient">
            <Button type="submit" variant={variant} dataTestId="on-card" icon={<Text dataTestId="mark">x</Text>}>Abrir</Button>
          </Card>
        </FormHoldProvider>
      </UiProvider>,
    );
    expect(screen.getByTestId('on-card').getAttribute('aria-disabled')).toBe('true');
    expect(exactSeen(getComputedStyle(screen.getByTestId('mark')).color, fillOf())).toBeGreaterThanOrEqual(4.5);
  });
});

describe('a ghost Button in a setting written inside a gradient Card', () => {
  const setting = { title: 'Entrega', checked: true, onChange: vi.fn(), copy: COPY };
  const button = <Button variant="ghost">Abrir</Button>;
  const cases = (['light', 'dark'] as const).flatMap((mode) => [
    { mode, name: 'SettingGroup', paper: <SettingGroup {...setting} inactiveHint="Ative">{button}</SettingGroup> },
    { mode, name: 'SettingToggle', paper: <SettingToggle {...setting} titleAction={button} /> },
  ]);

  it.each(cases)('$name writes its own ink, not the card\u2019s, $mode', ({ mode, paper }) => {
    const theme = createUiTheme({ mode });
    const { unmount } = render(<UiProvider theme={theme}>{button}</UiProvider>);
    const own = inkOf();
    unmount();
    render(<UiProvider theme={theme}><Card variant="gradient">{paper}</Card></UiProvider>);
    expect(inkOf()).toBe(own);
  });
});
