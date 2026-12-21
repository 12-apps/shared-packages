import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Button } from './Button.native';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';

// Which button is told to grow is what native layout follows: jsdom lays nothing
// out, so each case reads the button's own style (FUT-7072).
const look = (testId: string) => {
  const { alignSelf, flexGrow, width } = getComputedStyle(screen.getByTestId(testId));
  return { alignSelf, flexGrow, width };
};

/** Filled: it grows along the row, and keeps the stretch across it. */
const FILLS = { alignSelf: 'stretch', flexGrow: '1', width: '' };
/** Only stretched: what a column gets, and a row that must not be touched. */
const STRETCHES = { alignSelf: 'stretch', flexGrow: '', width: '' };

const full = (testId: string, style?: React.ComponentProps<typeof Button>['style']) => (
  <Button dataTestId={testId} fullWidth style={style}>
    Entrar
  </Button>
);

describe('Button fullWidth in native rows and columns', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error');
  });

  // Cloning the filled button must not cost React its keys.
  afterEach(() => {
    expect(vi.mocked(console).error).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('fills the room a row leaves, in a Box, a Stack, through a Fragment and reversed', () => {
    render(
      <>
        <Box direction="row">
          <Button>Depois</Button>
          {full('box')}
        </Box>
        <Stack direction="row" divider={<View />}>
          <Button>Depois</Button>
          {full('stack')}
        </Stack>
        <Box direction="row-reverse">
          <>
            {full('fragment')}
            {[full('listed')].map((button) => React.cloneElement(button, { key: 'listed' }))}
          </>
        </Box>
        <Box style={{ flexDirection: 'row' }}>{full('styled', { marginLeft: 16 })}</Box>
        <Box direction="row" scroll>
          {full('scrolled')}
        </Box>
      </>,
    );
    for (const testId of ['box', 'stack', 'fragment', 'listed', 'styled', 'scrolled']) {
      expect(look(testId), testId).toEqual(FILLS);
    }
  });

  it.each([
    ['flex', <Box key="c" flex={1} />],
    ['grow', <Box key="c" grow={1} />],
    ['a flex style', <View key="c" style={{ flex: 1 }} />],
    ['a flexGrow style', <View key="c" style={[{ flexGrow: 1 }]} />],
  ])('takes nothing from a sibling that claims the room with %s', (_name, sibling) => {
    render(
      <Box direction="row">
        {sibling}
        {full('beside')}
      </Box>,
    );
    expect(look('beside')).toEqual(STRETCHES);
  });

  it('keeps only the stretch in a column that hugs its content', () => {
    render(
      <Box align="center">
        <Box>{full('hugging')}</Box>
        <Stack>{full('stacked')}</Stack>
      </Box>,
    );
    expect(look('hugging')).toEqual(STRETCHES);
    expect(look('stacked')).toEqual(STRETCHES);
  });

  it('keeps only the stretch in a column or a bare View inside a row', () => {
    render(
      <Box direction="row">
        <Box>{full('nested')}</Box>
        <View>{full('bare')}</View>
      </Box>,
    );
    for (const testId of ['nested', 'bare']) expect(look(testId), testId).toEqual(STRETCHES);
  });

  it('leaves a button with its own width, and one without fullWidth, alone', () => {
    render(
      <Box direction="row">
        <Button dataTestId="hug">Depois</Button>
        {full('sized', { width: 120 })}
      </Box>,
    );
    expect(look('sized')).toEqual({ ...STRETCHES, width: '120px' });
    expect(look('hug').flexGrow).toBe('');
  });

  it('follows a box that changes direction without remounting its children', () => {
    const tree = (direction: 'row' | 'column') => (
      <Box direction={direction}>
        <Button dataTestId="other">Depois</Button>
        {full('turning')}
      </Box>
    );
    const { rerender } = render(tree('column'));
    const before = screen.getByTestId('turning');
    expect(look('turning')).toEqual(STRETCHES);
    rerender(tree('row'));
    expect(look('turning')).toEqual(FILLS);
    expect(screen.getByTestId('turning')).toBe(before);
    rerender(tree('column'));
    expect(look('turning')).toEqual(STRETCHES);
    expect(screen.getByTestId('turning')).toBe(before);
  });
});
