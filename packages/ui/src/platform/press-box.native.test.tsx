import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Platform, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PressBox } from './press-box.native';

/** What each `Pressable` and `View` is given: react-native-web drops what a device reads. */
const pressables = vi.hoisted((): Array<Record<string, unknown>> => []);
const views = vi.hoisted((): Array<Record<string, unknown>> => []);

vi.mock('react-native', async (importOriginal) => {
  const React = await import('react');
  const actual = await importOriginal<typeof import('react-native')>();
  const kept = <C extends React.ElementType>(Component: C, into: Array<Record<string, unknown>>) =>
    React.forwardRef<unknown, React.ComponentProps<C>>((props, ref) => {
      into.push(props as Record<string, unknown>);
      return React.createElement(Component as React.ElementType, { ...(props as object), ref });
    });
  return {
    ...actual,
    Pressable: kept(actual.Pressable, pressables),
    View: kept(actual.View, views),
    Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } },
  };
});

beforeEach(() => {
  pressables.splice(0);
  views.splice(0);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const box = (props: React.ComponentProps<typeof PressBox>): React.ReactElement => (
  <PressBox testID="box" {...props}>
    <Text>Mesa 4</Text>
  </PressBox>
);

describe('PressBox', () => {
  it('stays a Pressable while disabled, and so says it is disabled', () => {
    render(box({ disabled: true }));
    expect(pressables).toContainEqual(expect.objectContaining({ testID: 'box', disabled: true }));
    expect(screen.getByTestId('box').matches('[aria-disabled="true"]')).toBe(true);
  });

  it('is one accessible element on a device while there is nothing to press for', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    render(box({}));
    expect(pressables).toEqual([]);
    expect(views).toContainEqual(
      expect.objectContaining({ testID: 'box', accessible: true, focusable: true, collapsable: false }),
    );
  });

  it.each(['onPress', 'onLongPress', 'onPressIn', 'onPressOut', 'onPressMove', 'onHoverIn', 'onHoverOut'])(
    'stays a Pressable for %s alone',
    (handler) => {
      const own = vi.fn();
      render(box({ [handler]: own }));
      expect(pressables).toContainEqual(expect.objectContaining({ testID: 'box', [handler]: own }));
    },
  );
});
