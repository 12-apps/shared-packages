import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from '../components/layout/Box/Box.native';
import { BoxButton } from '../components/layout/BoxButton/BoxButton.native';
import { Text } from '../components/typography/Text/Text.native';
import { UiProvider } from '../provider/UiProvider.native';

const draw = (ui: React.ReactElement) => render(<UiProvider>{ui}</UiProvider>);
const type = (id: string) => {
  const { fontSize, lineHeight } = screen.getByTestId(id).style;
  return { fontSize, lineHeight };
};

describe('a size in px(N) on a device', () => {
  it('is that number of dp', () => {
    draw(<><Text size="px(20)" testID="px">3 h</Text><Text size={20} testID="plain">3 h</Text></>);
    expect(type('px')).toEqual({ fontSize: '20px', lineHeight: '24px' });
    expect(type('px')).toEqual(type('plain'));
  });
});

describe('the size a container says on a device', () => {
  it.each([
    ['a Box', (words: React.ReactNode) => <Box text={{ size: 'px(20)' }}>{words}</Box>],
    ['a BoxButton', (words: React.ReactNode) => <BoxButton text={{ size: 'px(20)' }}>{words}</BoxButton>],
  ])('is taken from %s by a Text that states none', (_name, around) => {
    draw(<>{around(<><Text testID="t">+3</Text><Text size={30} testID="own">+3</Text></>)}</>);
    expect(type('t')).toEqual({ fontSize: '20px', lineHeight: '24px' });
    expect(type('own').fontSize).toBe('30px');
  });
});
