/* eslint-disable test-flakiness/no-focus-check -- the clock is stopped and the focus moves in the same task: a wait would hang. */
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import type * as React from 'react';
import type * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { holdAndMove, host, liftAll, liftFrom, SHIFT, standRows, targetIn } from './__tests__/native-drag.fixture';
import { at, draw, LayoutObserver, windowOf } from './__tests__/native-grid.native';
import type { ScheduleGridCell } from './ScheduleGrid.types.native';

type Pressed = ReactNative.PressableProps & { testID?: string };
const pressables = vi.hoisted((): object[] => []);

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactNative>();
  const Pressable = (props: ReactNative.PressableProps & React.RefAttributes<ReactNative.View>): React.JSX.Element => {
    pressables.push(props);
    return <actual.Pressable {...props} />;
  };
  return { ...actual, Pressable };
});

const actionsOf = (id: string) => (pressables as Pressed[]).filter(({ testID }) => testID === `sg-block-${id}`).at(-1);
const labelsOf = (id: string) => actionsOf(id)?.accessibilityActions?.map(({ label }) => label);
const askFor = (id: string, actionName: string): void =>
  act(() => {
    actionsOf(id)?.onAccessibilityAction?.({ nativeEvent: { actionName } } as ReactNative.AccessibilityActionEvent);
    vi.advanceTimersByTime(20);
  });
const said = (): string | null => screen.getByTestId('sg-live').textContent;
const key = (on: Element, name: string, held: object = {}): void =>
  act(() => {
    fireEvent.keyDown(on, { key: name, ...held });
    vi.advanceTimersByTime(20);
  });

describe('ScheduleGrid (native) without a drag', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    pressables.length = 0;
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    windowOf(1280);
    standRows();
  });
  afterEach(() => {
    liftAll();
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('a screen reader’s actions', () => {
    it('are the four steps in the host’s words, and only what the block can do', () => {
      const { props } = host();
      const { again } = draw(props);
      const move = ['Mover para o dia anterior', 'Mover para o dia seguinte'];
      const copy = ['Copiar para o dia anterior', 'Copiar para o dia seguinte'];
      expect(labelsOf('s1')).toEqual([...move, ...copy]);
      expect(labelsOf('b1')).toBeUndefined();
      again({ ...props, onCopy: undefined });
      expect(labelsOf('s1')).toEqual(move);
      again({ ...props, readOnly: true });
      expect(labelsOf('s1')).toBeUndefined();
    });

    it('move and copy one day, and say what came of it', () => {
      const { on, props } = host();
      draw(props);
      askFor('s1', 'copyOn');
      expect(on.onCopy).toHaveBeenCalledExactlyOnceWith('s1', [2]);
      expect(said()).toBe('08:00–14:00 copiado para Qua 21/10');
      askFor('s1', 'moveBack');
      expect(on.onMove).toHaveBeenCalledExactlyOnceWith('s1', 'ana', 0);
      expect(said()).toBe('08:00–14:00 movido para Ana Lima, Seg 19/10');
    });

    it('refuse a day that is taken, and one past the end', () => {
      const { on, props } = host();
      const week: Record<number, ScheduleGridCell> = { 0: { blocks: [SHIFT] }, 1: { blocks: [], closed: true } };
      draw({ ...props, cell: (rowId, day) => (rowId === 'ana' && week[day]) || { blocks: [] } });
      for (const step of ['moveBack', 'moveOn', 'copyOn']) {
        askFor('s1', step);
        expect(said()).toBe('Não dá para pôr aí: o dia está ocupado ou fechado');
      }
      expect(on.onMove).not.toHaveBeenCalled();
      expect(on.onCopy).not.toHaveBeenCalled();
    });

    it('let go of what a finger holds, and say so', () => {
      const { on, props } = host();
      draw({ ...props, touchDrag: 'always' });
      const from = at('block-s1');
      holdAndMove(['ana', 1], [['ana', 5]]);
      expect(labelsOf('s1')).toEqual(['Cancelar o arraste']);
      askFor('s1', 'cancelDrag');
      expect(said()).toBe('Arraste cancelado');
      liftFrom(from, ['ana', 5]);
      expect(on.onMove).not.toHaveBeenCalled();
      expect(labelsOf('s1')).toHaveLength(4);
    });
  });

  describe('a keyboard in a browser', () => {
    it('goes by the arrows to the nearest day that has something to focus', () => {
      const { props } = host();
      draw(props);
      key(targetIn('ana', 2), 'ArrowRight');
      expect(targetIn('ana', 5)).toHaveFocus();
      key(targetIn('ana', 5), 'ArrowDown');
      expect(targetIn('bia', 5)).toHaveFocus();
    });

    it('copies with Shift and moves with Alt, and says no on a block that cannot', () => {
      const { on, props } = host();
      draw(props);
      key(at('block-s1'), 'ArrowRight', { shiftKey: true });
      expect(on.onCopy).toHaveBeenCalledExactlyOnceWith('s1', [2]);
      key(at('block-s1'), 'ArrowLeft', { altKey: true });
      expect(on.onMove).toHaveBeenCalledExactlyOnceWith('s1', 'ana', 0);
      key(at('block-b1'), 'ArrowLeft', { altKey: true });
      expect(said()).toBe('Este turno não muda por aqui');
      expect(at('block-s1')).toHaveAttribute('aria-keyshortcuts', 'Alt+ArrowLeft Alt+ArrowRight Shift+ArrowLeft Shift+ArrowRight');
    });

    it('rings a block a mouse focused from the first key on, pressed or let go', () => {
      const { props } = host();
      draw(props);
      const visible = vi.spyOn(Element.prototype, 'matches');
      for (const event of [fireEvent.keyDown, fireEvent.keyUp]) {
        visible.mockReturnValue(false);
        fireEvent.focusIn(at('block-s1'));
        expect(at('block-s1').style.outlineWidth).toBe('0px');
        expect(at('block-s1').style.outlineStyle).toBe('solid');
        visible.mockReturnValue(true);
        event(at('block-s1'), { key: 'Shift' });
        expect(at('block-s1').style.outlineWidth).toBe('2px');
        fireEvent.focusOut(at('block-s1'));
      }
    });

    it('takes the focus along with a moved block, and to the block a "+" made', () => {
      const { props } = host();
      const { again } = draw(props);
      // A host that does what it is asked: the block goes where it was put, and a "+" makes one.
      const on = { s1: 1, made: -1 };
      const redraw = (): void =>
        again({
          ...props,
          onMove: (_id, _row, day) => {
            on.s1 = day;
            redraw();
          },
          onCreate: (_row, days) => {
            on.made = days[0] ?? -1;
            redraw();
          },
          cell: (rowId, day) => {
            if (rowId === 'ana' && day === on.s1) return { blocks: [SHIFT] };
            return { blocks: rowId === 'ana' && day === on.made ? [{ ...SHIFT, id: 'new' }] : [] };
          },
        });
      redraw();
      key(at('block-s1'), 'ArrowRight', { altKey: true });
      expect(at('cell-ana-2')).toContainElement(at('block-s1'));
      expect(at('block-s1')).toHaveFocus();
      const plus = targetIn('ana', 4) as HTMLElement;
      key(plus, 'Enter');
      act(() => void fireEvent.click(plus, { detail: 0 }));
      expect(at('block-new')).toHaveFocus();
    });

    it('leaves the focus alone once a mouse went elsewhere before the host’s block came', () => {
      const { props } = host();
      const { again } = draw(props);
      fireEvent.click(targetIn('ana', 5), { detail: 1 });
      fireEvent.pointerDown(at('block-b1'));
      again({ ...props, cell: (rowId, day) => ({ blocks: rowId === 'ana' && day === 5 ? [{ ...SHIFT, id: 'new' }] : [] }) });
      expect(at('block-new')).not.toHaveFocus();
    });
  });
});
