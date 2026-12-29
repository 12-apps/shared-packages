import { createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Blockquote } from './Blockquote';
import { expectQuieter } from '../../../tokens/__tests__/held-from';

/**
 * The web `Blockquote` takes the shared contract's `testID` and `dataTestId`
 * next to the DOM's `data-testid`. Each spelling must land on the element as
 * `data-testid`, and none of the other two may reach the DOM as an attribute.
 * A component reading only `data-testid` fails the first two cases.
 */
describe('Blockquote (web) test id spellings', () => {
  const SPELLINGS = ['testID', 'dataTestId', 'data-testid'] as const;

  for (const spelling of SPELLINGS) {
    it(`honours ${spelling}`, () => {
      const { container } = render(
        <Blockquote {...{ [spelling]: 'quote' }} author="Ada" source="Notes">
          Quote
        </Blockquote>,
      );
      expect(screen.getByTestId('quote')).toHaveTextContent('Quote');
      expect(container.querySelectorAll('[testid], [datatestid]')).toHaveLength(0);
    });
  }
});

/**
 * Round 1 measured the source line at 3.77:1 in light mode: 12px at 0.7 inside
 * a citation at 0.8. The author alone is quieter now, in its ink, and the source is the
 * theme's `text.secondary` with no opacity, as on the native `Blockquote`.
 */
describe('Blockquote (web) citation inks', () => {
  it('draws the author quieter, and inks the source in the secondary text', () => {
    render(
      <Blockquote author="Ada" source="Notes">
        Quote
      </Blockquote>,
    );
    const author = getComputedStyle(screen.getByText('— Ada'));
    expect(author.opacity).toBe('');
    expectQuieter(author.color, 'rgba(0, 0, 0, 0.87)', '#fff');
    const source = screen.getByText('Notes');
    expect(source).toHaveStyle({ color: createTheme().palette.text.secondary });
    expect(source).not.toHaveStyle({ opacity: '0.7' });
    expect(source.parentElement).not.toHaveStyle({ opacity: '0.8' });
  });
});
