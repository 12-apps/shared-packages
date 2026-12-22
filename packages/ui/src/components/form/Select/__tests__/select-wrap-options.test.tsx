import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { MenuSelect, Select } from '../Select';

const LONG = 'The system is down in the store, and the order cannot be prepared at the promised time';
const OPTIONS = [
  { value: 'system', label: LONG },
  { value: 'missing', label: 'Item not available' },
];

const open = (): void => {
  fireEvent.mouseDown(screen.getByRole('combobox'));
};
const styleOf = (name: string): CSSStyleDeclaration => getComputedStyle(screen.getByRole('option', { name }));

afterEach(cleanup);

// jsdom lays nothing out: that the open menu is the field's width, and the text
// whole inside it, is measured in a browser by the harness's marketplace-order spec.
describe('Select wrapOptions', () => {
  it.each([
    ['Select', Select],
    ['MenuSelect', MenuSelect],
  ])('%s wraps every row, the placeholder too, and no row widens the menu', (_name, Field) => {
    render(<Field options={OPTIONS} value="" placeholder="Choose the reason" wrapOptions />);
    open();
    for (const name of [LONG, 'Item not available', 'Choose the reason']) {
      const row = styleOf(name);
      expect([row.whiteSpace, row.overflowWrap, row.width, row.minWidth]).toEqual(['normal', 'anywhere', '0px', '100%']);
    }
  });

  it('leaves the rows alone when unset: one line each, as wide as their words', () => {
    render(<Select options={OPTIONS} value="missing" />);
    open();
    expect(styleOf(LONG).whiteSpace).toBe('nowrap');
    expect(styleOf(LONG).minWidth).not.toBe('100%');
  });

  it('breaks a word longer than the line in the search box too', () => {
    render(<Select options={OPTIONS} value="missing" searchable wrapOptions />);
    open();
    expect(styleOf(LONG).overflowWrap).toBe('anywhere');
  });

  it('leaves the search box rows alone when unset', () => {
    render(<Select options={OPTIONS} value="missing" searchable />);
    open();
    expect(styleOf(LONG).overflowWrap).not.toBe('anywhere');
  });
});
