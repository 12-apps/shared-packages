import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useScrolledSinceTap } from './useScrolledSinceTap.native';
import { FieldScrollView } from '../../../platform/scroll-scope.native';
import { hearsTaps, noteTap } from '../../../platform/scroll-since-tap.native';
import { AlertDialog } from '../../data-display/AlertDialog/index.native';
import { Dialog } from '../../feedback/Dialog/index.native';
import { AppFrame } from '../AppFrame/index.native';
import { Drawer, DrawerContent } from '../Drawer/index.native';
import { Screen } from '../Screen/index.native';
import { ScrollArea } from '../ScrollArea/index.native';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return { ...actual, ScrollView: vi.fn((props) => React.createElement(actual.ScrollView, props)) };
});

type Drawn = { horizontal?: boolean; onScrollBeginDrag?: (event: object) => void };
const scrollView = vi.mocked(ReactNative.ScrollView as unknown as ReturnType<typeof vi.fn>);

/** react-native-web sends no drag of its own, so the scroller drawn last is told of one. */
const drag = (): void => {
  const { onScrollBeginDrag } = scrollView.mock.lastCall?.[0] as Drawn;
  act(() => onScrollBeginDrag?.({}));
};
/** react-native-web's own listener reads the finger, so there is one. */
const touch = (target: Element): void => void fireEvent.touchStart(target, { changedTouches: [{ identifier: 1, target, pageX: 0, pageY: 0, force: 1 }] });
const scrolled = (): boolean => renderHook(() => useScrolledSinceTap()).result.current();
const word = <Text testID="word">Pay</Text>;

beforeEach(() => {
  noteTap();
  scrollView.mockClear();
});

const nothing = (): void => undefined;
const PLACES: Record<string, React.ReactElement> = {
  Screen: <Screen>{word}</Screen>,
  AppFrame: <AppFrame><AppFrame.Main>{word}</AppFrame.Main></AppFrame>,
  ScrollArea: <ScrollArea regionLabel="List">{word}</ScrollArea>,
  FieldScrollView: <FieldScrollView>{word}</FieldScrollView>,
  Dialog: <Dialog open>{word}</Dialog>,
  AlertDialog: <AlertDialog open title="Delete?">{word}</AlertDialog>,
  Drawer: <Drawer open onClose={nothing}><DrawerContent>{word}</DrawerContent></Drawer>,
};

describe('useScrolledSinceTap (native)', () => {
  it.each(Object.entries(PLACES))('hears the drags and the taps in %s', async (_name, ui) => {
    render(ui);
    const inside = await screen.findByTestId('word');
    expect(scrolled()).toBe(false);
    drag();
    expect(scrolled()).toBe(true);
    touch(inside);
    expect(scrolled()).toBe(false);
  });

  it.each<[string, React.ReactElement]>([
    ['Screen', <Screen key="s" scroll={false}>{word}</Screen>],
    ['AppFrame', <AppFrame key="a">{word}</AppFrame>],
  ])('hears a tap on what %s pins outside its scroller', (_name, ui) => {
    render(<><FieldScrollView>{null}</FieldScrollView>{ui}</>);
    drag();
    expect(scrolled()).toBe(true);
    touch(screen.getByTestId('word'));
    expect(scrolled()).toBe(false);
  });

  it('does not count a sideways drag', () => {
    render(<FieldScrollView horizontal>{word}</FieldScrollView>);
    drag();
    render(<ScrollArea regionLabel="Photos" orientation="horizontal">{word}</ScrollArea>);
    drag();
    expect(scrolled()).toBe(false);
  });

  it('counts a key pressed in a text field as a tap', () => {
    render(<FieldScrollView>{word}</FieldScrollView>);
    drag();
    (hearsTaps as { onKeyPress?: () => void }).onKeyPress?.();
    expect(scrolled()).toBe(false);
  });

  it('leaves the host its own handlers', () => {
    const onTouchStart = vi.fn();
    const onScrollBeginDrag = vi.fn();
    render(<Screen onTouchStart={onTouchStart} scrollViewProps={{ onTouchStart, onScrollBeginDrag }}>{word}</Screen>);
    drag();
    touch(screen.getByTestId('word'));
    expect(onScrollBeginDrag).toHaveBeenCalledTimes(1);
    expect(onTouchStart).toHaveBeenCalledTimes(2);
  });
});
