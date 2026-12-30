/** `wrapLabel` on the native Chip: as many lines as the label takes, the pill growing from its own height. */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Chip } from '../Chip.native';
import type { ChipProps } from '../Chip.types.native';

const draw = (props: Partial<ChipProps>) => {
  render(<Chip label="Ativo — DNS ainda não aponta para cá" testID="chip" {...props} />);
  return { pill: screen.getByTestId('chip').style, label: screen.getByTestId('chip-label').style };
};

describe('Chip wrapLabel (native)', () => {
  it.each([['sm', '24px'], ['md', '32px']] as const)('grows from its own height up and gives way in a row: %s', (size, minHeight) => {
    const { pill, label } = draw({ wrapLabel: true, size });
    expect([pill.height, pill.minHeight, pill.flexShrink, pill.maxWidth]).toEqual(['auto', minHeight, '1', '100%']);
    expect([label.paddingTop, label.paddingBottom]).toEqual(['2px', '2px']);
    // react-native-web cuts a label to one line in its class names, never in its style.
    expect(screen.getByTestId('chip-label').className).not.toMatch(/whiteSpace|textOverflow/u);
  });

  it('lets a word wider than the pill break inside it, beside an icon and a delete too', () => {
    expect(draw({ wrapLabel: true, icon: 'i', deletable: true, onDelete: () => undefined }).label.minWidth).toBe('0px');
  });

  it('keeps an inline pill\'s corners clear of its lines, and round without it', () => {
    expect(draw({ wrapLabel: true, inline: true }).pill.borderTopLeftRadius).toBe('16px');
    cleanup();
    expect(draw({ inline: true }).pill.borderTopLeftRadius).toBe('999px');
  });

  it('holds an inline pill to its label', () => {
    const { pill, label } = draw({ wrapLabel: true, inline: true });
    expect([pill.height, pill.minHeight, label.paddingLeft]).toEqual(['auto', '', '0px']);
  });

  it('leaves a chip without it on one line', () => {
    const { pill, label } = draw({});
    expect([pill.height, pill.minHeight, pill.flexShrink]).toEqual(['32px', '', '']);
    expect(screen.getByTestId('chip-label').className).toMatch(/whiteSpace|textOverflow/u);
    expect([label.paddingTop, label.minWidth]).toEqual(['', '']);
  });
});
