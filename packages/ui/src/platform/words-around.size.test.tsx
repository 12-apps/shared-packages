import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from '../components/layout/Box/Box';
import { BoxButton } from '../components/layout/BoxButton/BoxButton';
import { Heading } from '../components/typography/Heading/Heading';
import { Text } from '../components/typography/Text/Text';

const draw = (ui: React.ReactElement) => render(<ThemeProvider theme={createTheme()}>{ui}</ThemeProvider>);
const type = (id: string) => {
  const { fontSize, lineHeight } = getComputedStyle(screen.getByTestId(id));
  return { fontSize, lineHeight };
};

const spacing = (id: string): string => getComputedStyle(screen.getByTestId(id)).letterSpacing;

describe('a size in px(N)', () => {
  it('is that very px on a Text, at the line height of a size in px', () => {
    draw(<Text size="px(12)" testID="t">3 h</Text>);
    expect(type('t')).toEqual({ fontSize: '12px', lineHeight: '1.2' });
  });

  it('wins over the size a caption draws at', () => {
    draw(<Text variant="caption" size="px(10.5)" testID="t">3 h</Text>);
    expect(type('t').fontSize).toBe('10.5px');
  });

  it('is no size at all where it names no step: the Text keeps the one it stands at', () => {
    draw(<><Text size={'huge' as never} testID="off">a</Text><Text testID="plain">b</Text></>);
    expect(type('off').fontSize).toBe(type('plain').fontSize);
  });
});

describe('the size a container says', () => {
  it.each([
    ['px(12)', '12px'],
    [13, '0.8125rem'],
  ] as const)('%s is on the box, and its Text inherits it', (size, written) => {
    draw(<Box text={{ size }} testID="box"><Text weight="bold" testID="t">+3</Text></Box>);
    expect(type('box').fontSize).toBe(written);
    expect(type('t')).toEqual({ fontSize: 'inherit', lineHeight: '1.2' });
  });

  it('leaves the spacing of the letters to the words around, unless the Text has its own', () => {
    draw(
      <Box text={{ size: 'px(12)' }}>
        <Text testID="plain">a</Text>
        <Text tracking={0.1} testID="tracked">b</Text>
        <Text variant="caption" testID="caption">c</Text>
        <Text size="px(12)" testID="sized">d</Text>
      </Box>,
    );
    expect(spacing('plain')).toBe('inherit');
    expect(spacing('tracked')).toBe('0.1em');
    expect(spacing('caption')).toMatch(/em$/u);
    expect(spacing('sized')).toBe('0.00938em');
  });

  it('follows a size the page sets on the box', () => {
    draw(
      <>
        <style>{'[data-testid="host"] [data-testid="box"] { font-size: 13px; }'}</style>
        <div data-testid="host"><BoxButton text={{ size: 'px(12)' }} testID="box"><Text testID="t">+3</Text></BoxButton></div>
      </>,
    );
    expect([type('box').fontSize, type('t').fontSize]).toEqual(['13px', 'inherit']);
  });

  it('gives way to the size a Text states, and leaves a Heading, a fitted line and a text inside a text alone', () => {
    draw(
      <Box text={{ size: 'px(12)' }}>
        <Text size="lg" testID="own">a</Text>
        <Heading testID="heading">b</Heading>
        <Text fitLine testID="fitted">c</Text>
        <Text size="lg">d <Text testID="inside">e</Text></Text>
      </Box>,
    );
    draw(<><Heading testID="plain-heading">b</Heading><Text testID="plain">e</Text></>);
    expect(type('own').fontSize).toBe('1.125rem');
    expect(type('heading')).toEqual(type('plain-heading'));
    expect(type('fitted').fontSize).toContain('12px');
    expect(spacing('fitted')).toBe(spacing('plain'));
    expect(type('inside')).toEqual(type('plain'));
  });
});
