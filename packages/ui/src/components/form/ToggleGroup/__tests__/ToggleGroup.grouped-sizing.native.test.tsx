/** The grouped look's sizing on native (FUT-7083): the web's numbers, as dp. */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { ToggleGroup } from '../ToggleGroup.native';

const options = [
  { value: 'all', label: 'Tudo' },
  { value: 'late', label: 'Atrasados' },
];

describe('ToggleGroup grouped sizing (native)', () => {
  it('draws the group at its height and each part at the sizes asked', () => {
    render(
      <ToggleGroup variant="exclusive" options={options} value="all" dataTestId="filter"
        groupHeight={46} partMinHeight={44} partPaddingX={1.75} labelSize={14} labelWeight="semibold" />,
    );
    const group = screen.getByTestId('filter').style;
    expect([group.height, group.alignItems]).toEqual(['46px', 'center']);
    const part = screen.getByTestId('filter-item-late').style;
    expect([part.minHeight, part.paddingLeft, part.marginTop, part.marginLeft]).toEqual(['44px', '14px', '0px', '4px']);
    const label = screen.getByText('Atrasados').style;
    expect([label.fontSize, label.fontWeight]).toEqual(['14px', '600']);
  });

  it('keeps the size\'s own numbers and 500 when unset', () => {
    render(<ToggleGroup variant="exclusive" options={options} value="all" size="sm" dataTestId="plain" />);
    const part = screen.getByTestId('plain-item-late').style;
    expect([part.paddingLeft, part.marginTop]).toEqual(['12px', '4px']);
    expect(screen.getAllByText('Atrasados')[0]!.style.fontWeight).toBe('500');
  });
});
