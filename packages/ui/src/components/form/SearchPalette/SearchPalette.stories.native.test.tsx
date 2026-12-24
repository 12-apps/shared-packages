/** The stories on a device: what stands around the palette follows the theme that draws it. */
import { render, screen } from '@testing-library/react';
import type * as React from 'react';
import { describe, expect, it } from 'vitest';

import meta, { EmptyQuery, WithResults } from './SearchPalette.stories';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

type Part = () => React.ReactElement;
const [decorate] = [meta.decorators].flat() as unknown as Array<(story: Part) => React.ReactElement>;

/** A page that is not the colour of the palette's own paper. */
const PAGE = { light: { default: '#eeeeee' }, dark: { default: '#000000' } };

/** Draws a story as the native Storybook does: its decorator, inside the provider. */
const draw = (story: { render?: unknown }, mode: 'light' | 'dark') => {
  const theme = createUiTheme({ mode, palette: { background: PAGE[mode] } });
  render(<UiProvider theme={theme}>{decorate?.(story.render as Part)}</UiProvider>);
  return theme.palette;
};
const css = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};
/** The ground of the box around the palette: the outermost one that is painted, the document's own left out. */
const groundOf = (node: HTMLElement): string => {
  const painted: string[] = [];
  for (let box = node.parentElement; box && box !== document.body; box = box.parentElement) {
    const { backgroundColor } = getComputedStyle(box);
    if (backgroundColor && backgroundColor !== 'rgba(0, 0, 0, 0)') painted.push(backgroundColor);
  }
  return painted.at(-1) ?? '';
};

describe.each(['light', 'dark'] as const)('the SearchPalette stories on a device, in %s', (mode) => {
  it('stand on the page of the theme', () => {
    const { background } = draw(EmptyQuery, mode);
    expect(groundOf(screen.getByTestId('search-palette-filters'))).toBe(css(background.default));
  });

  it('write the hint in the quiet ink of the theme', () => {
    const { text } = draw(EmptyQuery, mode);
    const { color } = getComputedStyle(screen.getByText('Comece a digitar para buscar…'));
    expect(color).toBe(css(text.secondary));
  });

  it('draw the icon of a result in the ink of the theme', () => {
    const { text } = draw(WithResults, mode);
    const icon = screen.getByTestId('search-palette-results').querySelector('svg');
    expect(icon?.querySelector('path')?.getAttribute('fill') ?? icon?.getAttribute('fill')).toBe(text.secondary);
  });
});
