import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Blockquote } from './Blockquote';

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
