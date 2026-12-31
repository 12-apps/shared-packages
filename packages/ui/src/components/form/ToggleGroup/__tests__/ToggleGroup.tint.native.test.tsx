/** The native `selection={tinted}`: the web's outlined options and washed choice. */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { contrastRange, css, drawnContrast } from './off-pairs';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { tinted } from '../../../../toggle-group-extras/index.native';
import { alpha } from '../../../../tokens/color';
import { createUiTheme } from '../../../../tokens/theme';
import { ToggleGroup } from '../ToggleGroup.native';
import type { ToggleGroupProps } from '../ToggleGroup.types.native';

const options = [
  { value: 'late', label: 'Demorou' },
  { value: 'wrong', label: 'Veio errado' },
];

function draw(mode: 'light' | 'dark', props: Partial<ToggleGroupProps> = {}) {
  const theme = createUiTheme({ mode });
  render(
    <UiProvider theme={theme}>
      <ToggleGroup variant="exclusive" options={options} value="wrong" selection={tinted} dataTestId="why" {...props} />
    </UiProvider>,
  );
  return { palette: theme.palette, part: (value: string) => screen.getByTestId(`why-item-${value}`).style, label: (text: string) => screen.getByText(text) };
}

describe.each(['light', 'dark'] as const)('native ToggleGroup selection={tinted}, %s theme', (mode) => {
  it('outlines an unchosen option in the divider, on the paper', () => {
    const { palette, part, label } = draw(mode);
    const style = part('late');
    expect([style.borderTopWidth, style.borderTopColor, style.backgroundColor, style.minWidth]).toEqual(['1px', css(palette.divider), css(palette.background.paper), '0px']);
    expect(label('Demorou').style.color).toBe(css(palette.text.primary));
  });

  it('folds a label too long for its option, centred, and never past the option', () => {
    const { label } = draw(mode);
    for (const text of ['Demorou', 'Veio errado']) {
      const { whiteSpace, textAlign, flexShrink, minWidth } = getComputedStyle(label(text));
      expect([whiteSpace, textAlign, flexShrink, minWidth]).toEqual(['pre-wrap', 'center', '1', '0px']);
      expect(getComputedStyle(label(text).parentElement!).maxWidth).toBe('100%');
    }
  });

  it('keeps the text and icon of an equal option 1dp off the line at both ends, and the side padding in a row that hugs', () => {
    const room = (fullWidth: boolean) => {
      const { part, label } = draw(mode, { fullWidth, partPaddingX: 0.5 });
      const content = getComputedStyle(label('Demorou').parentElement!);
      const { paddingLeft, paddingRight } = getComputedStyle(screen.getByTestId('why-item-late'));
      const held = [part('late').borderLeftWidth, paddingLeft, paddingRight, content.paddingLeft, content.paddingRight, content.marginLeft, content.marginRight, content.gap, content.alignSelf, content.justifyContent, content.maxWidth];
      cleanup();
      return held;
    };
    expect(room(true)).toEqual(['1px', '0px', '0px', '1px', '1px', '0px', '0px', '4px', 'stretch', 'center', '']);
    expect(room(false)).toEqual(['1px', '4px', '4px', '0px', '0px', '0px', '0px', '8px', '', '', '100%']);
  });

  it('draws the chosen one in a tenth of the colour, the colour\'s line and a readable dark ink', () => {
    const { palette, part, label } = draw(mode);
    const { main, dark } = palette.primary;
    const style = part('wrong');
    expect([style.backgroundColor, style.borderTopColor, style.borderTopWidth]).toEqual([css(alpha(main, 0.1)), css(main), '1px']);
    const ink = label('Veio errado').style.color;
    if (mode === 'light') expect(ink).toBe(css(dark));
    expect(drawnContrast(ink, style.backgroundColor, palette.background.paper)).toBeGreaterThanOrEqual(4.5);
  });
});

it('holds the ink of the choice at the contrast the theme declares', () => {
  const theme = { ...createUiTheme(), contrast: { text: 7 } };
  render(
    <UiProvider theme={theme}>
      <ToggleGroup variant="exclusive" options={options} value="wrong" selection={tinted} dataTestId="why" />
    </UiProvider>,
  );
  const ink = screen.getByText('Veio errado').style.color;
  expect(drawnContrast(ink, screen.getByTestId('why-item-wrong').style.backgroundColor, theme.palette.background.paper)).toBeGreaterThanOrEqual(7);
});

it('draws an option that is off, chosen or not, in the disabled ink', () => {
  const { palette, part, label } = draw('light', { disabled: true });
  contrastRange(label('Veio errado').style.color, part('wrong').backgroundColor, palette.background.default);
  contrastRange(label('Demorou').style.color, part('late').backgroundColor, palette.background.default);
});

it.each(['framed', 'segmented'] as const)('is drawn filled by the %s look', (look) => {
  const { palette, part } = draw('light', { look });
  expect(part('wrong').backgroundColor).toBe(css(palette.primary.main));
});
