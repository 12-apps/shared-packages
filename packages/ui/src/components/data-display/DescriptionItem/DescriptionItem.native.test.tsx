import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { describe, expect, it } from 'vitest';

import { DescriptionItem } from './DescriptionItem.native';

describe('DescriptionItem (native)', () => {
  it('stacks an uppercase label over a semibold value, under the web test ids', () => {
    render(<DescriptionItem label="Cliente" value="Maria" />);
    expect(screen.getByTestId('description-item')).toHaveStyle({ flexDirection: 'column', alignItems: 'flex-start', maxWidth: '100%' });
    expect(screen.getByTestId('description-item-label')).toHaveTextContent('Cliente');
    // The inline style, not `toHaveStyle`: jsdom resolves text styles to react-native-web's own reset.
    const label = screen.getByTestId('description-item-label').style;
    expect([label.textTransform, label.marginBottom, label.fontSize]).toEqual(['uppercase', '4px', '12px']);
    const value = screen.getByText('Maria').style;
    expect([value.fontSize, value.fontWeight, value.lineHeight]).toEqual(['14px', '600', '24px']);
  });

  it('puts the pair on one line, the label giving way before the value leaves the screen', () => {
    render(<DescriptionItem label="Total" value={42} orientation="horizontal" data-testid="total" />);
    expect(screen.getByTestId('total')).toHaveStyle({ flexDirection: 'row', alignItems: 'center', gap: '8px' });
    expect(screen.getByTestId('total-label')).toHaveStyle({ maxWidth: '60%', flexShrink: '0' });
    expect(screen.getByTestId('total-value')).toHaveStyle({ flexShrink: '1' });
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it.each([
    ['center', 'center', 'center'],
    ['end', 'flex-end', 'right'],
  ] as const)('aligns both parts to %s, and the lines of each', (align, edge, textAlign) => {
    render(<DescriptionItem label="Total" value="R$ 10,00" align={align} />);
    expect(screen.getByTestId('description-item')).toHaveStyle({ alignItems: edge });
    expect(screen.getByTestId('description-item-label')).toHaveStyle({ textAlign });
    expect(screen.getByText('R$ 10,00')).toHaveStyle({ textAlign });
  });

  it('renders a value that is not plain text as it was given', () => {
    render(<DescriptionItem label="Estado" value={<Text testID="own">Pago</Text>} />);
    expect(screen.getByTestId('description-item-value')).toContainElement(screen.getByTestId('own'));
    expect(screen.getByTestId('own').style.fontWeight).not.toBe('600');
  });
});
