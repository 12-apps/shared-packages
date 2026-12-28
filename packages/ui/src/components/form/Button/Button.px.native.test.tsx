import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { Button } from './Button.native';
import type { ButtonProps } from './Button.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { DEFAULT_FIELD_HEIGHT, fieldHeightPx } from '../../../tokens/field-height.core';
import { Box } from '../../layout/Box/Box.native';

const pressable = vi.hoisted(() => vi.fn<(props: Record<string, unknown>) => void>());
/** react-native-web drops an unknown prop before the DOM: only what the button hands `Pressable` shows a leak. */
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, Record<string, unknown>>(function Pressable(props, ref) {
    pressable(props);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
  });
  return { ...actual, Pressable };
});

/** `labelSize`, `paddingX`, and `px(N)` on the two height props (FUT-7261), native half: dp, exactly. */

const SM_HEIGHT = fieldHeightPx(DEFAULT_FIELD_HEIGHT, 'sm');
const draw = (props: Partial<ButtonProps>) =>
  render(<Button size="sm" dataTestId="act" {...{ children: 'Relatar', ...props }} />);
const button = () => screen.getByTestId('act');
/** The inline style: jsdom computes react-native-web's own 14px class over it. */
const labelStyle = () => screen.getByText('Relatar').style;
const ICON = { icon: <i />, children: undefined, 'aria-label': 'Remover' } as const;

describe('Button labelSize and paddingX (native)', () => {
  it('draws the label at a design size or a step, its line height with it', () => {
    const { unmount } = draw({ labelSize: 13 });
    expect(labelStyle()).toMatchObject({ fontSize: '13px', lineHeight: '22.75px' });
    unmount();
    draw({ labelSize: 'xs' });
    expect(labelStyle().fontSize).toBe('12px');
  });

  it('is nothing on an inline button, whose label keeps the size\'s own type', () => {
    const { unmount } = draw({ inline: true });
    const { fontSize, lineHeight } = labelStyle();
    unmount();
    draw({ inline: true, labelSize: 24 });
    expect(labelStyle()).toMatchObject({ fontSize, lineHeight });
    expect(fontSize).not.toBe('24px');
  });

  it('draws paddingX as dp in both spellings, over dense, and on an icon-only button', () => {
    const literal = draw({ paddingX: 'px(6)', dense: true });
    expect(button()).toHaveStyle({ paddingLeft: '6px', paddingRight: '6px' });
    literal.unmount();
    const design = draw({ paddingX: 0 });
    expect(button()).toHaveStyle({ paddingLeft: '0px', paddingRight: '0px' });
    design.unmount();
    draw({ ...ICON, paddingX: 'px(8)' });
    expect(button()).toHaveStyle({ paddingLeft: '8px', paddingRight: '8px' });
  });

  it('is nothing on a tapSize square or an inline button', () => {
    const { unmount } = draw({ paddingX: 'px(8)', tapSize: 44 });
    expect(button()).toHaveStyle({ paddingLeft: '0px' });
    unmount();
    draw({ paddingX: 'px(8)', inline: true });
    expect(button()).toHaveStyle({ paddingLeft: '0px' });
  });
});

describe('Button px(N) heights (native)', () => {
  it('minTapHeight="px(N)" is N, under the size\'s own height too, where a number is a floor', () => {
    const { unmount } = draw({ minTapHeight: 'px(20)' });
    expect(button()).toHaveStyle({ minHeight: '20px', minWidth: '64px' });
    unmount();
    draw({ minTapHeight: 20 });
    expect(button()).toHaveStyle({ minHeight: `${SM_HEIGHT}px` });
  });

  it('minTapHeight="px(N)" keeps an icon-only button square', () => {
    draw({ ...ICON, minTapHeight: 'px(48)' });
    expect(button()).toHaveStyle({ minHeight: '48px', minWidth: '48px' });
  });

  it('a plain minTapHeight leaves an icon-only button the width it had', () => {
    draw({ ...ICON, minTapHeight: 60 });
    expect(button()).toHaveStyle({ minHeight: '60px', minWidth: `${SM_HEIGHT}px` });
  });

  it('minTapHeight="px(N)" is the inline line\'s height', () => {
    draw({ inline: true, minTapHeight: 'px(30)' });
    expect(button()).toHaveStyle({ minHeight: '30px', minWidth: '0px' });
  });

  it('tapSize="px(40)" is a 40dp square', () => {
    draw({ tapSize: 'px(40)' });
    expect(button()).toHaveStyle({ width: '40px', height: '40px', minWidth: '0px', minHeight: '0px' });
  });

  it('none of the props reaches the element', () => {
    draw({ labelSize: 13, paddingX: 'px(8)', minTapHeight: 'px(40)', tapSize: 'px(40)' });
    const handed = pressable.mock.lastCall?.[0] ?? {};
    expect(handed).toHaveProperty('testID', 'act');
    expect(Object.keys(handed).filter((name) => /^(labelSize|paddingX|minTapHeight|tapSize)$/u.test(name))).toEqual([]);
  });
});

const layout: { notify?: ResizeObserverCallback } = {};
class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

describe('Button labelSize and paddingX with below (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  /** Draws the button in a card of that width, and waits until a probe under its own line shows the width is known. */
  const card = async (width: number, props: Partial<ButtonProps>) => {
    render(
      <UiProvider>
        <Box container="card" dataTestId="card">
          <Button size="sm" dataTestId="act" below={{ width: 148, dense: true, labelSize: 12 }} {...{ children: 'Relatar', ...props }} />
          <Button size="sm" dataTestId="probe" below={{ width: width + 1, dense: true }}>Sonda</Button>
        </Box>
      </UiProvider>,
    );
    const element = screen.getByTestId('card');
    Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
    Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 120 });
    act(() => layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver));
    await waitFor(() => expect(screen.getByTestId('probe')).toHaveStyle({ paddingLeft: '8px' }));
  };

  it('under the width, below\'s label size and dense padding win, as the web\'s query does', async () => {
    await card(140, { labelSize: 13, paddingX: 'px(20)' });
    expect(button()).toHaveStyle({ paddingLeft: '8px', paddingRight: '8px' });
    expect(labelStyle().fontSize).toBe('12px');
  });

  it('at the width, the button keeps its own', async () => {
    await card(148, { labelSize: 13, paddingX: 'px(20)' });
    expect(button()).toHaveStyle({ paddingLeft: '20px' });
    expect(labelStyle().fontSize).toBe('13px');
  });

  it('under the width, an icon-only button keeps its paddingX: dense is nothing there', async () => {
    await card(140, { ...ICON, paddingX: 'px(6)' });
    expect(button()).toHaveStyle({ paddingLeft: '6px', paddingRight: '6px' });
  });
});
