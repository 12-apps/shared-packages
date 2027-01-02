import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { mutedHere } from '../../../../tokens/words-on-fill';
import { RadioGroup } from '../RadioGroup';

const OPTIONS = [
  { value: 'off', label: 'Off', description: 'silent' },
  { value: 'late', label: 'Late', description: 'one sound' },
  { value: 'all', label: 'All', description: 'every sound', disabled: true },
];

describe.each(['light', 'dark'] as const)('RadioGroup tiles (web), %s', (mode) => {
  const theme = createTheme({ palette: { mode } });
  const draw = (props: Partial<React.ComponentProps<typeof RadioGroup>> = {}) =>
    render(
      <ThemeProvider theme={theme}>
        <RadioGroup variant="tiles" aria-label="Sound" value="off" options={OPTIONS} dataTestId="tiles" {...props} />
      </ThemeProvider>,
    );
  const css = (testId: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(testId));
  const spaced = (colour: string): string => colour.replaceAll(' ', '');

  it('draws each option as a washed tile 48px tall, the disabled one faded', () => {
    draw();
    const tile = css('tiles-option-1');
    expect(spaced(tile.backgroundColor)).toBe(spaced(theme.palette.action.hover));
    expect([tile.minHeight, tile.borderRadius, tile.opacity]).toEqual(['3rem', '4px', '']);
    expect(css('tiles-option-2').opacity).toBe('0.45');
    expect(getComputedStyle(screen.getByText('silent')).display).toBe('block');
  });

  /** What the look says of `part`, over the radios' own rules: jsdom weighs no selector, so the rule itself is read. */
  const said = (part: string): string[] => {
    const rules = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
    const around = [...document.querySelectorAll(':has([role="radiogroup"])')].flatMap((each) => [...each.classList]);
    const own = around.map((name) => rules.split(`.${name} ${part}{`)[1]?.split('}')[0]).find((each) => each !== undefined);
    return (own ?? '').split(';').map(spaced);
  };

  it.each([
    ['.MuiRadioGroup-root', ['gap:8px']],
    ['.MuiFormControlLabel-root', ['margin:0px', 'padding-left:8px', 'padding-right:8px', 'padding-top:4px', 'padding-bottom:4px', 'align-items:center']],
    ['.MuiFormControlLabel-label .MuiTypography-root', ['font-size:0.875rem', 'line-height:1.3']],
    ['.MuiFormControlLabel-label .MuiTypography-caption', ['font-size:0.75rem', `color:${mutedHere(theme)}`]],
    ['.MuiRadio-root', ['padding:4px', 'margin-right:4px']],
    ['.MuiRadio-root .MuiSvgIcon-root', ['font-size:1.125rem']],
    ['.MuiFormControlLabel-root.Mui-disabled .MuiTypography-root', [`color:${theme.palette.text.primary}`]],
  ])('sizes, spaces and inks %s', (part, told) => {
    draw();
    expect(said(part)).toEqual(expect.arrayContaining(told.map(spaced)));
  });

  it('draws the chosen radio in the body ink in neutral, and in the colour otherwise', () => {
    const { unmount } = draw({ color: 'neutral' });
    const neutral = css('tiles-radio-0').color;
    unmount();
    draw({ color: 'success' });
    const coloured = css('tiles-radio-0').color;
    expect(neutral).not.toBe(coloured);
    draw({ color: 'neutral', dataTestId: 'words' });
    expect(neutral).toBe(css('words-option-0').color);
  });

  it('keeps the native radios, their name and their choice', () => {
    const onChange = vi.fn();
    draw({ onChange });
    expect(screen.getByRole('radiogroup', { name: 'Sound' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('Late'));
    expect(onChange).toHaveBeenLastCalledWith(expect.anything(), 'late');
    expect(screen.getByRole('radio', { name: /All/ })).toBeDisabled();
  });
});
