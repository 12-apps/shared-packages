/** `text.wrapAnywhere` on the web box itself, so words that are no `Text` break too. */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { Text } from '../../typography/Text/Text';

const breakOf = (id: string): string => getComputedStyle(screen.getByTestId(id)).overflowWrap;

describe('Box text.wrapAnywhere (web)', () => {
  it.each([
    [true, 'anywhere'],
    ['break-word', 'break-word'],
    [false, 'normal'],
    [undefined, ''],
  ] as const)('%s', (wrapAnywhere, written) => {
    render(<Box text={{ wrapAnywhere }} dataTestId="box">loja.example</Box>);
    expect(breakOf('box')).toBe(written);
  });

  it('writes nothing for a box with no text, or with other words', () => {
    render(<Box dataTestId="none"><Box text={{ align: 'end' }} dataTestId="other" /></Box>);
    expect([breakOf('none'), breakOf('other')]).toEqual(['', '']);
  });

  it('gives way to the caller\'s own sx', () => {
    render(<Box text={{ wrapAnywhere: true }} sx={{ overflowWrap: 'normal' }} dataTestId="box" />);
    expect(breakOf('box')).toBe('normal');
  });

  it('is stopped by a Text that says no, which outside such a box writes nothing', () => {
    render(
      <>
        <Box text={{ wrapAnywhere: true }}><Text wrapAnywhere={false} testID="inside">loja</Text></Box>
        <Text wrapAnywhere={false} testID="outside">loja</Text>
      </>,
    );
    expect([breakOf('inside'), breakOf('outside')]).toEqual(['normal', '']);
  });
});
