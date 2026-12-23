import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { Pressable, Text, type View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { InteractiveTooltip, type InteractiveTooltipProps } from './index.native';
import { drawnAt, layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { goBack, standAt, tapAt } from '../../../platform/__tests__/pressed-layer';
import { Button } from '../../form/Button/Button.native';

const motion = vi.hoisted(() => vi.fn(() => false));
vi.mock('../../../platform/reduced-motion.native', () => ({ useReducedMotion: () => motion() }));

/** Until the next test, whose `beforeEach` takes it back. */
const askForLessMotion = (): void => void motion.mockReturnValue(true);

let layout: LaidOut;
beforeEach(() => {
  motion.mockReturnValue(false);
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 100 });
});
afterEach(() => layout.undo());

const Tip = React.forwardRef<View, Partial<InteractiveTooltipProps>>((props, ref) => (
  <InteractiveTooltip ref={ref} dataTestId="tip" hoverContent="95,2%" pinnedContent="60 erros em 1.247" {...props}>
    {props.children ?? <Button>Terça</Button>}
  </InteractiveTooltip>
));
Tip.displayName = 'Tip';

const trigger = (): HTMLElement => screen.getByTestId('tip-trigger');
const bubble = (): HTMLElement => screen.getByTestId('tip-content');
const closed = (): Promise<void> => waitFor(() => expect(screen.queryByTestId('tip-content')).toBeNull());
const landsAt = (left: number, top: number): Promise<void> =>
  waitFor(() => expect(drawnAt(screen.getByTestId('tip-layer-panel'))).toMatchObject({ left, top }));

function open(props: Partial<InteractiveTooltipProps> = {}, at = { x: 100, y: 200 }) {
  const view = render(<Tip {...props} />);
  standAt('tip-trigger', at.x, at.y);
  fireEvent.click(trigger());
  return view;
}

describe('InteractiveTooltip (native): a press pins it', () => {
  it('shows the pinned content and says so, beside the press of the child', async () => {
    const calls = { onPin: vi.fn(), onUnpin: vi.fn(), onClick: vi.fn() };
    open({ onPin: calls.onPin, onUnpin: calls.onUnpin, children: <Button onClick={calls.onClick}>Terça</Button> });
    expect(bubble().textContent).toBe('60 erros em 1.247');
    expect(calls.onPin).toHaveBeenCalledTimes(1);
    expect(calls.onClick).toHaveBeenCalledTimes(1);
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    await landsAt(20, 234);
    tapAt('tip-layer-backdrop', 110, 210);
    await closed();
    expect(calls.onUnpin).toHaveBeenCalledTimes(1);
    expect(calls.onPin).toHaveBeenCalledTimes(1);
    expect(calls.onClick).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a press outside', () => tapAt('tip-layer-backdrop', 5, 500)],
    ['Back', goBack],
  ])('is unpinned by %s, and gives the focus back', async (_name, leave) => {
    const onUnpin = vi.fn();
    open({ onUnpin });
    leave();
    await closed();
    expect(onUnpin).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
  });

  it('shows the hover content when it cannot be pinned, and tells nobody', async () => {
    const onPin = vi.fn();
    const onUnpin = vi.fn();
    open({ clickable: false, onPin, onUnpin });
    expect(bubble().textContent).toBe('95,2%');
    goBack();
    await closed();
    expect(onPin).not.toHaveBeenCalled();
    expect(onUnpin).not.toHaveBeenCalled();
  });

  it('gives a button inside its first press, and stays open', () => {
    const onPress = vi.fn();
    open({ pinnedContent: <Pressable onPress={onPress}><Text>Ver erros</Text></Pressable> });
    fireEvent.click(screen.getByText('Ver erros'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(bubble()).toBeTruthy();
  });

  it('draws no bubble for nothing to say', () => {
    open({ pinnedContent: '' });
    expect(screen.queryAllByTestId('tip-content')).toHaveLength(0);
  });

  it('opens nothing from a disabled button', () => {
    open({ children: <Button disabled>Terça</Button> });
    expect(screen.queryAllByTestId('tip-content')).toHaveLength(0);
  });

  it('leaves nothing running when it is unmounted open', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.useFakeTimers();
    try {
      const { unmount } = open({ pulse: true });
      unmount();
      act(() => vi.advanceTimersByTime(5000));
      expect(error).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      error.mockRestore();
    }
  });
});

describe('InteractiveTooltip (native): names', () => {
  it('leaves the child its own id when it is given none', () => {
    render(
      <InteractiveTooltip hoverContent="a" pinnedContent="b">
        <Button dataTestId="mine">Terça</Button>
      </InteractiveTooltip>,
    );
    fireEvent.click(screen.getByTestId('mine'));
    expect(screen.getByTestId('interactive-tooltip-content').textContent).toBe('b');
  });

  it.each([
    [{}, '60 erros em 1.247'],
    [{ 'aria-label': 'Terça', pinnedContent: <Text>60</Text> }, 'Terça'],
  ])('is a dialog called what it says, or what it is given', (props, name) => {
    open(props);
    expect(within(screen.getByRole('dialog', { name })).getByRole('tooltip')).toBe(bubble());
  });

  it('gives its ref the bubble', () => {
    const ref = React.createRef<View>();
    render(<Tip ref={ref} />);
    fireEvent.click(trigger());
    expect(ref.current).toBe(bubble());
  });
});

describe('InteractiveTooltip (native): place and look', () => {
  it.each([[0, 16], [280, 104]])('keeps 16 from the edge beside a trigger at %i', async (x, left) => {
    open({}, { x, y: 200 });
    await landsAt(left, 234);
  });

  it('goes over a trigger at the foot of the window', async () => {
    open({}, { x: 100, y: 540 });
    await landsAt(20, 426);
  });

  it.each([[undefined, '288px'], [120, '120px'], [0.5, '160px']])('caps a maxWidth of %s at %s', (maxWidth, cap) => {
    open({ maxWidth });
    expect(bubble().style.maxWidth).toBe(cap);
  });

  it('paints four opaque looks, and the glow of the primary colour', () => {
    const paint = (props: Partial<InteractiveTooltipProps>): string => {
      const { unmount } = open(props);
      const { backgroundColor, boxShadow } = getComputedStyle(bubble());
      unmount();
      expect(backgroundColor).toMatch(/^rgb\(/);
      return `${backgroundColor} ${boxShadow}`;
    };
    const looks = (['default', 'dark', 'light', 'glass'] as const).map((variant) => paint({ variant }));
    expect(new Set([...looks, paint({ glow: true })]).size).toBe(5);
  });

  it.each([
    ['sm', '12px', '18px'],
    ['md', '14px', '21px'],
    ['lg', '16px', '24px'],
  ] as const)('sets the text of %s in %s, on lines of %s', (size, fontSize, lineHeight) => {
    open({ size });
    expect(screen.getByText('60 erros em 1.247').style).toMatchObject({ fontSize, lineHeight });
  });

  it('pulses, unless the device asks for less motion', () => {
    const { unmount } = open({ pulse: true });
    expect(screen.getByTestId('tip-pulse').style.transform).toContain('scale');
    unmount();
    askForLessMotion();
    open({ pulse: true });
    expect(screen.getByTestId('tip-pulse').style.transform).toBe('');
  });
});
