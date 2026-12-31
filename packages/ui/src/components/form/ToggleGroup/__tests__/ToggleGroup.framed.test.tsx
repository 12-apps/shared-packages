/** `look="framed"` on the web (FUT-8176): the frame, the parts, the inks, the pointer, disabled and quiet. */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ToggleGroup } from '../ToggleGroup';
import type { ToggleGroupProps } from '../ToggleGroup.types';
import { ruleStyle } from './framed-css';
import { contrastRange } from './off-pairs';

const theme = createTheme({
  palette: {
    primary: { main: '#b4552e', dark: '#941e15', contrastText: '#ffffff' },
    text: { primary: '#1c231c', secondary: '#505a50', disabled: '#a0a8a0' },
    divider: '#d0d6ce',
    background: { paper: '#fefefe' },
    action: { disabledBackground: '#e0e0e0' },
  },
});

const MAIN = 'rgb(180, 85, 46)';
const INK = 'rgb(28, 35, 28)';
const PAPER = 'rgb(254, 254, 254)';

const options = [
  { value: 'windows', label: 'Windows' },
  { value: 'linux', label: 'Linux' },
  { value: 'android', label: 'Android', disabled: true },
];

function draw(props: Partial<Omit<ToggleGroupProps, 'ref'>> = {}) {
  render(
    <ThemeProvider theme={theme}>
      <ToggleGroup look="framed" variant="exclusive" options={options} value="windows" dataTestId="os" {...props} />
    </ThemeProvider>,
  );
  const part = (value: string) => screen.getByTestId(`os-item-${value}`);
  return { group: screen.getByTestId('os'), part };
}

describe('ToggleGroup look="framed": the frame', () => {
  it('is one hairline in the divider, corner 6, padding 4, on the paper ground, over the row', () => {
    const { group } = draw();
    const style = getComputedStyle(group);
    expect([style.borderTopWidth, style.borderTopStyle, style.borderTopColor]).toEqual(['1px', 'solid', 'rgb(208, 214, 206)']);
    expect([style.borderRadius, style.paddingTop, style.paddingLeft]).toEqual(['0.375rem', '0.25rem', '0.25rem']);
    expect(style.backgroundColor).toBe(PAPER);
    expect([style.display, style.gridAutoFlow, style.gridAutoColumns]).toEqual(['grid', 'column', 'minmax(0, 1fr)']);
    expect([style.width, style.maxWidth, style.boxSizing]).toEqual(['100%', '100%', 'border-box']);
    expect(group).toHaveAttribute('data-look', 'framed');
  });

  it('hugs its parts, still equal columns, when fullWidth is false', () => {
    const style = getComputedStyle(draw({ fullWidth: false }).group);
    expect([style.display, style.width, style.alignSelf, style.gridAutoColumns]).toEqual(['inline-grid', 'auto', 'flex-start', 'minmax(0, 1fr)']);
  });

  it('draws the same frame with glass, tone and groupHeight, which do not apply', () => {
    const { group } = draw({ glass: true, tone: 'field', groupHeight: 90 });
    const style = getComputedStyle(group);
    expect([style.backgroundColor, style.borderRadius, style.paddingTop, style.borderTopColor]).toEqual([PAPER, '0.375rem', '0.25rem', 'rgb(208, 214, 206)']);
    expect(ruleStyle(group)['backdrop-filter']).toBe('none');
    expect(style.height).toBe('');
  });
});

describe('ToggleGroup look="framed": the parts', () => {
  it('are the grouped parts: margin, field corner and height, on one line', () => {
    const linux = draw().part('linux');
    const rules = ruleStyle(linux);
    expect([rules.margin, rules['border-radius']]).toEqual(['4px', '8px']);
    const style = getComputedStyle(linux);
    expect([style.minHeight, style.minWidth, style.whiteSpace]).toEqual(['2.5rem', '0', 'nowrap']);
  });

  it('give their side padding to the label: spacers that shrink, a label row that does not', () => {
    const { part } = draw();
    const linux = part('linux');
    expect([getComputedStyle(linux).paddingLeft, getComputedStyle(linux).paddingRight]).toEqual(['0px', '0px']);
    for (const pseudo of ['::before', '::after'] as const) {
      const spacer = ruleStyle(linux, pseudo);
      expect([spacer.width, spacer.flex, spacer['min-width']]).toEqual(['1rem', '0 1 auto', '0']);
    }
    const label = screen.getByText('Linux');
    const row = getComputedStyle(label.parentElement!);
    expect([row.flex, row.maxWidth, row.overflow]).toEqual(['0 0 auto', '100%', 'hidden']);
    const style = getComputedStyle(label);
    expect([style.overflow, style.textOverflow, style.minWidth]).toEqual(['hidden', 'ellipsis', '0']);
  });

  it('keep an icon\'s size when the label is cut', () => {
    const { part } = draw({ options: [{ value: 'linux', label: 'Linux', icon: <svg /> }] });
    expect(ruleStyle(part('linux').querySelector('svg')!)['flex-shrink']).toBe('0');
  });

  it('take the caller\'s labelWeight, labelSize, partMinHeight and partPaddingX', () => {
    const { part } = draw({ labelWeight: 'semibold', labelSize: 14, partMinHeight: 48, partPaddingX: 1.5 });
    const style = getComputedStyle(part('linux'));
    expect([style.fontWeight, style.fontSize, style.minHeight]).toEqual(['600', '0.875rem', '3rem']);
    expect(ruleStyle(part('linux'), '::before').width).toBe('12px');
  });

  it('keep the other looks\' labels as they were', () => {
    draw({ look: 'grouped' });
    expect(screen.getByText('Linux').tagName).toBe('DIV');
  });
});

describe('ToggleGroup look="framed": inks and pointer', () => {
  it('draws an unchosen part on paper in the text ink, and washes it in action.hover under the pointer', () => {
    const linux = draw().part('linux');
    expect([getComputedStyle(linux).backgroundColor, getComputedStyle(linux).color]).toEqual([PAPER, INK]);
    const hover = ruleStyle(linux, ':hover');
    expect([hover['background-color'], hover.color]).toEqual([theme.palette.action.hover, '#1c231c']);
  });

  it('keeps the chosen part\'s fill under the pointer, where grouped darkens it', () => {
    const windows = draw().part('windows');
    expect(getComputedStyle(windows).backgroundColor).toBe(MAIN);
    expect(ruleStyle(windows, ':hover')['background-color']).toBe('#b4552e');
  });

  it('keeps the gradient steady under the pointer', () => {
    const windows = draw({ gradient: true }).part('windows');
    const resting = 'linear-gradient(135deg, #b4552e, #941e15)';
    expect(ruleStyle(windows)['background-image']).toBe(resting);
    expect(ruleStyle(windows, ':hover')['background-image']).toBe(resting);
  });

  it('leaves the quiet choice its own look', () => {
    const windows = draw({ selection: 'quiet' }).part('windows');
    const style = getComputedStyle(windows);
    expect(style.color).toBe(INK);
    expect(style.boxShadow).toContain('inset');
    expect(style.backgroundColor).not.toBe(MAIN);
    expect(ruleStyle(windows, ':hover')['background-color']).toBe(ruleStyle(windows)['background-color']);
  });

  it('adds the focus ring in the chosen colour', () => {
    const linux = draw().part('linux');
    linux.classList.add('Mui-focusVisible');
    expect(getComputedStyle(linux).outline).toContain('#b4552e');
  });
});

describe('ToggleGroup look="framed": disabled and busy', () => {
  it('reads a disabled part disabled, on paper', () => {
    const style = getComputedStyle(draw().part('android'));
    expect(style.backgroundColor).toBe(PAPER);
    contrastRange(style.color, PAPER, PAPER);
    expect(ruleStyle(screen.getByTestId('os-item-android')).border).toBe('0px solid');
  });

  it('greys a disabled chosen part, gradient included, and keeps its place', () => {
    for (const gradient of [false, true]) {
      const windows = draw({ disabled: true, gradient }).part('windows');
      const style = getComputedStyle(windows);
      expect([style.backgroundColor, style.backgroundImage]).toEqual(['rgb(224, 224, 224)', 'none']);
      contrastRange(style.color, style.backgroundColor, PAPER);
      expect(windows).toHaveAttribute('aria-pressed', 'true');
      cleanup();
    }
  });

  it('ignores a tap and says aria-busy while busy', () => {
    const onChange = vi.fn();
    const { group, part } = draw({ busy: true, onChange });
    fireEvent.click(part('linux'));
    expect(onChange).not.toHaveBeenCalled();
    expect(group).toHaveAttribute('aria-busy', 'true');
  });
});

describe('ToggleGroup look="framed": several chosen parts', () => {
  /** The side margin each part after the first ends up with. */
  const lefts = (look: 'framed' | 'grouped', value: string[]) => {
    const { part } = draw({ look, variant: 'multiple', value, options: options.map((option) => ({ ...option, disabled: false })) });
    const found = ['linux', 'android'].map((id) => ruleStyle(part(id))['margin-left']);
    cleanup();
    return found;
  };

  it('keeps the gap between chosen neighbours, two or three, so the parts stay equal', () => {
    expect(lefts('framed', ['windows', 'linux'])[0]).toBe('4px');
    expect(lefts('framed', ['linux', 'android'])[1]).toBe('4px');
    expect(lefts('framed', ['windows', 'linux', 'android'])).toEqual(['4px', '4px']);
  });

  it('leaves the grouped look joining them, as before', () => {
    expect(lefts('grouped', ['windows', 'linux'])[0]).toBe('0');
  });
});
