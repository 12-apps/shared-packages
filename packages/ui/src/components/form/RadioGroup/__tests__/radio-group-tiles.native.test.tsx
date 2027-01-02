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

describe.each(['light', 'dark'] as const)('RadioGroup tiles (native), %s', (mode) => {
  const theme = createUiTheme({ mode });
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
