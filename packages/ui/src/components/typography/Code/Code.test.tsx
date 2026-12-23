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
