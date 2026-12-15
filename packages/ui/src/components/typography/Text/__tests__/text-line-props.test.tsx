import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Text } from '../Text';

/**
 * FUT-6991: `noWrap`, `tabularNums` and `tracking` on the web, the three an
 * install code's digits set through `style` today.
 */
describe('Text noWrap, tabularNums and tracking (web)', () => {
  it('keeps one line, draws even digits and spreads the letters in em', () => {
    render(
      <Text variant="heading" size="xl" noWrap tabularNums tracking={0.08} dataTestId="code">
        483 920
      </Text>,
    );
    expect(screen.getByTestId('code')).toHaveStyle({
      whiteSpace: 'nowrap',
      fontVariantNumeric: 'tabular-nums',
      letterSpacing: '0.08em',
    });
  });

  it("replaces the variant's own tracking only when set", () => {
    render(
      <>
        <Text variant="caption" dataTestId="own">a</Text>
        <Text variant="caption" tracking={0} dataTestId="zero">b</Text>
      </>,
    );
    expect(screen.getByTestId('own')).not.toHaveStyle({ letterSpacing: '0em' });
    expect(screen.getByTestId('zero')).toHaveStyle({ letterSpacing: '0em' });
  });

  it('declares none of the three when unset, and keeps them off the DOM', () => {
    render(<Text dataTestId="plain">plain</Text>);
    const plain = screen.getByTestId('plain');
    expect(plain).not.toHaveStyle({ whiteSpace: 'nowrap' });
    expect(plain).not.toHaveStyle({ fontVariantNumeric: 'tabular-nums' });
    for (const attribute of ['nowrap', 'tabularnums', 'tracking', 'customnowrap']) {
      expect(plain).not.toHaveAttribute(attribute);
    }
  });
});
