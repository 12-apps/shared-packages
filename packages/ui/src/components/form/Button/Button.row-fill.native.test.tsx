import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Image, Pressable, ScrollView, Text as NativeText, TextInput, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Button } from './Button.native';
import { Box } from '../../layout/Box/Box.native';
import { fillRow } from '../../layout/Box/row-fill.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Text } from '../../typography/Text/Text.native';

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
        {full('direct')}
        <Box>{full('nested')}</Box>
        <View>{full('bare')}</View>
      </Box>,
    );
    expect(look('direct')).toEqual(FILLS);
    for (const testId of ['nested', 'bare']) expect(look(testId), testId).toEqual(STRETCHES);
  });

  it("lets the button's own style win over the growth a row gives it", () => {
    render(<Box direction="row">{full('held', { flexGrow: 0 })}</Box>);
    expect(look('held')).toEqual({ ...STRETCHES, flexGrow: '0' });
  });

  it("reads a scrolling box's direction from its content, not from its outer style", () => {
    render(
      <>
        <Box scroll style={{ flexDirection: 'row' }}>
          {full('column')}
        </Box>
        <Box direction="row" scroll style={{ flexDirection: 'column' }}>
          {full('row')}
        </Box>
      </>,
    );
    expect(look('column')).toEqual(STRETCHES);
    expect(look('row')).toEqual(FILLS);
  });

  const Opaque = () => <View style={{ flex: 1 }} />;
  const Memo = React.memo(Box);

  it.each([
    ['sets flex inside its own component', <Opaque key="c" />],
    ['is a wrapper the row cannot see into', <Memo key="c" />],
    ['grows by React Native\'s own default', <ScrollView key="c" />],
    ['styles itself from a function', <Pressable key="c" style={() => ({ flex: 1 })} />],
    ['hands the row its own children', <View key="c" style={{ display: 'contents' } as object} />],
  ])('leaves the button only stretched beside a sibling that %s', (_name, sibling) => {
    render(
      <Box direction="row">
        {sibling}
        {full('beside')}
      </Box>,
    );
    expect(look('beside')).toEqual(STRETCHES);
  });

  it.each([
    ['a Box', <Box key="c" />],
    ['a Stack', <Stack key="c" />],
    ['a Text', <Text key="c">Total</Text>],
    ['a Button', <Button key="c">Depois</Button>],
    ['a View', <View key="c" />],
    ['a native Text', <NativeText key="c">Total</NativeText>],
    ['a Pressable', <Pressable key="c" />],
    ['a TextInput', <TextInput key="c" />],
    ['an Image', <Image key="c" source={{ uri: 'data:,' }} />],
  ])('still fills beside %s', (_name, sibling) => {
    render(
      <Box direction="row">
        {sibling}
        {full('beside')}
      </Box>,
    );
    expect(look('beside')).toEqual(FILLS);
  });

  const list = (keys: string[]) => keys.map((key) => <View key={key} testID={key} />);

  it.each([
    ['grows from one item to two', { keys: ['a'] }, { keys: ['a', 'b'] }],
    ['shrinks from two items to one', { keys: ['a', 'b'] }, { keys: ['a'] }],
    ['turns from a column into a row', { keys: ['a'], direction: 'column' as const }, { keys: ['a'] }],
    ['turns from a row into a column', { keys: ['a'] }, { keys: ['a'], direction: 'column' as const }],
    ['gains a flexible sibling', { keys: ['a'] }, { keys: ['a'], flexible: true }],
    ['loses a flexible sibling', { keys: ['a'], flexible: true }, { keys: ['a'] }],
  ])('does not remount a one-item list when the row %s', (_name, from, to) => {
    const tree = ({ keys, direction = 'row', flexible }: { keys: string[]; direction?: 'row' | 'column'; flexible?: boolean }) => (
      <Stack direction={direction}>
        {list(keys)}
        {full('after-list')}
        <>{list(['framed'])}</>
        {flexible ? <Box flex={1} /> : null}
      </Stack>
    );
    const { rerender } = render(tree(from));
    const alone = screen.getByTestId('a');
    const framed = screen.getByTestId('framed');
    rerender(tree(to));
    expect(screen.getByTestId('a')).toBe(alone);
    expect(screen.getByTestId('framed')).toBe(framed);
  });

  function* once(testId: string) {
    yield <View key={testId} testID={testId} />;
  }

  // React's own warning for a generator as children, which a row lets through.
  const expectOnlyIteratorWarnings = () => {
    for (const [message] of vi.mocked(console).error.mock.calls) expect(String(message)).toMatch(/Iterators as children/);
    vi.mocked(console).error.mockClear();
  };

  it.each([
    ['a normal render', React.Fragment],
    ['StrictMode', React.StrictMode],
  ])('draws children that can be read only once, with and without a fullWidth button, in %s', (_name, Mode) => {
    render(
      <Mode>
        <Box direction="row">{once('alone')}</Box>
        <Box direction="row">
          {once('beside')}
          {full('after')}
        </Box>
        <Box direction="row">
          <>{once('framed')}</>
          {[once('nested')]}
        </Box>
      </Mode>,
    );
    for (const testId of ['alone', 'beside', 'framed', 'nested']) expect(screen.getByTestId(testId), testId).toBeTruthy();
    expect(look('after')).toEqual(STRETCHES);
    expectOnlyIteratorWarnings();
  });

  const Drawn = React.createContext(<View testID="from-context" />);

  it('draws a context placed directly in a row', () => {
    render(
      <Box direction="row">
        {Drawn as unknown as React.ReactNode}
        {full('beside-context')}
      </Box>,
    );
    expect(screen.getByTestId('from-context')).toBeTruthy();
    expect(look('beside-context')).toEqual(STRETCHES);
  });

  it('leaves the button only stretched beside a Set', () => {
    render(<Box direction="row">{new Set([<View key="a" />, <React.Fragment key="b">{full('in-set')}</React.Fragment>])}</Box>);
    expect(look('in-set')).toEqual(STRETCHES);
  });

  it('never iterates what it cannot read, and hands the children back as they came', () => {
    const read = vi.fn(() => [][Symbol.iterator]());
    const counted = { [Symbol.iterator]: read } as Iterable<React.ReactNode>;
    const button = full('held');
    const rows = [counted, [button, counted], [button, <>{counted}</>], [button, [counted]], [button, Drawn as unknown as React.ReactNode]];
    for (const children of rows) expect(fillRow(children, 'row')).toBe(children);
    expect(read).not.toHaveBeenCalled();
  });

  it('still fills beside values that draw no box', () => {
    const children = [false, true, null, undefined, '', 0, full('beside-values')];
    expect(fillRow(children, 'row')).not.toBe(children);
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

  it('leaves an inline button at its label width, even with fullWidth, as the web does on touch', () => {
    render(
      <Box direction="row">
        <Button>Depois</Button>
        <Button dataTestId="inline" inline fullWidth>
          Copiar
        </Button>
      </Box>,
    );
    expect(look('inline')).toEqual(STRETCHES);
  });

  it('still gives a fullWidth button the free room beside inline ones', () => {
    render(
      <Box direction="row">
        <Button inline>Copiar</Button>
        <Button dataTestId="inline-full" inline fullWidth>
          Abrir
        </Button>
        {full('plain')}
      </Box>,
    );
    expect(look('plain')).toEqual(FILLS);
    expect(look('inline-full')).toEqual(STRETCHES);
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
