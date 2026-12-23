import { createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Code } from './Code';

/**
 * The web `Code` takes the shared contract's `testID` and `dataTestId` next to
 * the DOM's `data-testid`, on the inline and the block variants. Each spelling
 * must land on the element as `data-testid`, and none of the other two may
 * reach the DOM as an attribute. A component reading only `data-testid` fails
 * the `testID` and `dataTestId` cases.
 */
describe('Code (web) test id spellings', () => {
  const SPELLINGS = ['testID', 'dataTestId', 'data-testid'] as const;
  const VARIANTS = ['inline', 'block'] as const;

  for (const variant of VARIANTS) {
    for (const spelling of SPELLINGS) {
      it(`honours ${spelling} on the ${variant} variant`, () => {
        const { container } = render(
          <Code {...{ [spelling]: 'code' }} variant={variant} copyable language="ts">
            const a = 1;
          </Code>,
        );
        expect(screen.getByTestId('code')).toHaveTextContent('const a = 1;');
        expect(container.querySelectorAll('[testid], [datatestid]')).toHaveLength(0);
      });
    }
  }
});

/**
 * Round 1 measured light-mode contrast under 4.5:1 on two inks the web and the
 * native `Code` share: inline code in `primary.main` on its own wash (4.04:1)
 * and line numbers at 0.5 opacity (3.15:1). Both now come from theme tokens.
 */
describe('Code (web) inks', () => {
  it('inks inline code in the dark primary in light mode', () => {
    const theme = createTheme();
    render(<Code dataTestId="inline">x</Code>);
    expect(screen.getByTestId('inline')).toHaveStyle({ color: theme.palette.primary.dark });
  });

  it('inks the line numbers in the secondary text, with no opacity', () => {
    const theme = createTheme();
    render(
      <Code variant="block" lineNumbers>
        {'a\nb'}
      </Code>,
    );
    const gutter = screen.getByText('1');
    expect(gutter).toHaveStyle({ color: theme.palette.text.secondary });
    expect(gutter).not.toHaveStyle({ opacity: '0.5' });
  });

  for (const variant of ['block', 'highlight'] as const) {
    it(`gives the copy button a 40px target, in a ${variant} tall enough for it`, () => {
      const theme = createTheme();
      render(
        <Code variant={variant} size="xs" copyable dataTestId="block">
          x
        </Code>,
      );
      const button = screen.getByRole('button');
      expect(button).toHaveStyle({ width: theme.typography.pxToRem(40), height: theme.typography.pxToRem(40) });
      expect(screen.getByTestId('block')).toHaveStyle({
        minHeight: `calc(${theme.typography.pxToRem(40)} + ${theme.spacing(2)})`,
      });
    });
  }
});

/**
 * Round 2 saw the 40px copy button cover the first line at 320 and 390: the
 * block itself scrolled, so a long `pre` line ran past its padding and under
 * the button. A copyable block now scrolls its `code` element alone, whose box
 * ends at the block's 60px right padding, left of the button (8px + 40px from
 * the edge). jsdom has no layout; the browser story `Code/Tests` "Copy Button
 * Clears Code" measures the boxes.
 */
describe('Code (web) copy button room', () => {
  for (const variant of ['block', 'highlight'] as const) {
    it(`scrolls the code, not the ${variant}, so no line runs under the button`, () => {
      const theme = createTheme();
      render(
        <Code variant={variant} copyable dataTestId="block">
          {'const aVeryLongLineOfCodeThatRunsPastTheNarrowestPhoneWidth = 1;'}
        </Code>,
      );
      const block = screen.getByTestId('block');
      expect(block).toHaveStyle({ overflow: 'visible', paddingRight: theme.typography.pxToRem(60) });
      const code = block.querySelector('code');
      expect(code).toHaveStyle({ display: 'block', overflowX: 'auto' });
    });
  }
});
