/** `text.wrapAnywhere` on the web box itself, so words that are no `Text` break too. */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { Card } from '../Card/Card';
import { Paragraph } from '../../typography/Paragraph/Paragraph';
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

  const WORDS = [
    ['Text', (props: { wrapAnywhere?: boolean; testID: string }) => <Text {...props}>loja</Text>],
    ['Paragraph', (props: { wrapAnywhere?: boolean; testID: string }) => <Paragraph {...props}>loja</Paragraph>],
  ] as const;

  it.each(WORDS)('is stopped by a %s that says no, straight in the box and in a Card on it', (_name, words) => {
    render(
      <Box text={{ wrapAnywhere: true }}>
        {words({ wrapAnywhere: false, testID: 'straight' })}
        <Card>{words({ wrapAnywhere: false, testID: 'in-card' })}</Card>
      </Box>,
    );
    expect([breakOf('straight'), breakOf('in-card')]).toEqual(['normal', 'normal']);
  });

  it.each(WORDS)('a %s writes its stated no outside such a box too, and nothing when it says nothing', (_name, words) => {
    render(<>{words({ wrapAnywhere: false, testID: 'no' })}{words({ testID: 'unset' })}</>);
    expect([breakOf('no'), breakOf('unset')]).toEqual(['normal', '']);
  });
});
