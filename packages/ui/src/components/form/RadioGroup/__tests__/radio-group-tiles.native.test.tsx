import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { UiProvider } from '../../../../provider/UiProvider.native';
import { createUiTheme } from '../../../../tokens/theme';
import { RadioGroup } from '../RadioGroup.native';

const OPTIONS = [
  { value: 'off', label: 'Off', description: 'silent' },
  { value: 'late', label: 'Late', description: 'one sound' },
  { value: 'all', label: 'All', description: 'every sound', disabled: true },
];

/** jsdom's own writing of `colour`, so both sides compare alike. */
const asRead = (colour: string): string => {
  const probe = document.createElement('div');
  probe.style.color = colour;
  return probe.style.color;
};

/** Of `style`, the keys `said` names: a plain object, so a mismatch prints. */
const same = (style: CSSStyleDeclaration, said: Partial<CSSStyleDeclaration>): void => {
  const read = Object.fromEntries(Object.keys(said).map((key) => [key, style[key as keyof CSSStyleDeclaration]]));
  expect(read).toEqual(said);
};

describe.each(['light', 'dark'] as const)('RadioGroup tiles (native), %s', (mode) => {
  const theme = createUiTheme({ mode, typography: { fontFamily: 'Lato' } });
  const draw = (props: Partial<React.ComponentProps<typeof RadioGroup>> = {}) =>
    render(
      <UiProvider theme={theme}>
        <RadioGroup variant="tiles" aria-label="Sound" value="off" options={OPTIONS} dataTestId="tiles" {...props} />
      </UiProvider>,
    );
  const css = (testId: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(testId));

  it('draws each option as a washed tile 48px tall, the disabled one faded', () => {
    draw();
    const tile = css('tiles-option-1');
    expect(tile.backgroundColor).toBe(asRead(theme.palette.action.hover));
    expect([tile.minHeight, tile.opacity]).toEqual(['48px', '1']);
    expect(css('tiles-option-2').opacity).toBe('0.45');
    expect(css('tiles-radio-0').width).toBe('26px');
  });

  it('spaces the tiles, and writes the note under the label', () => {
    draw();
    expect(getComputedStyle(screen.getByTestId('tiles-group')).gap).toBe('8px');
    same(css('tiles-option-1'), {
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: '8px',
      paddingTop: '4px',
      borderTopLeftRadius: '8px',
    });
    // The inline style: under jsdom the computed type is react-native-web's class default, whatever was asked.
    const words = (text: string): CSSStyleDeclaration => screen.getByText(text).style;
    same(words('Late'), { fontSize: '14px', fontFamily: theme.typography.fontFamily, color: asRead(theme.palette.text.primary), marginLeft: '4px' });
    same(words('one sound'), { fontSize: '12px', marginLeft: '4px' });
    expect([Number.parseFloat(words('Late').lineHeight), Number.parseFloat(words('one sound').lineHeight)]).toEqual([
      expect.closeTo(18.2),
      expect.closeTo(15.6),
    ]);
    expect(words('one sound').color).not.toBe(words('Late').color);
    expect(words('every sound').color).toBe(words('All').color);
    const tight = screen.getByText('Late').parentElement as HTMLElement;
    expect(getComputedStyle(tight).flexDirection).not.toBe('row');
  });

  it.each([
    ['default', '8px'],
    ['rows', '10px'],
  ] as const)('leaves the %s look its 42px target, its colour and its room', (variant, gap) => {
    draw({ variant, color: 'success' });
    const radio = screen.getByTestId('tiles-radio-0');
    expect([css('tiles-radio-0').width, css('tiles-radio-0').height]).toEqual(['42px', '42px']);
    expect(getComputedStyle(radio.firstElementChild as HTMLElement).borderTopColor).toBe(asRead(theme.palette.success.main));
    expect(getComputedStyle(screen.getByTestId('tiles-group')).gap).toBe(gap);
  });

  it.each(['neutral', 'success'] as const)('draws the chosen radio in %s', (color) => {
    draw({ color });
    const ring = getComputedStyle(screen.getByTestId('tiles-radio-0').firstElementChild as HTMLElement);
    expect(ring.borderTopColor).toBe(asRead(color === 'neutral' ? theme.palette.text.primary : theme.palette.success.main));
    expect(ring.width).toBe('15px');
  });

  it('reports a press, and none on a disabled tile', () => {
    const onChange = vi.fn();
    draw({ onChange });
    fireEvent.click(screen.getByRole('radio', { name: 'All every sound' }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('radio', { name: 'Late one sound' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.anything(), 'late');
  });
});
