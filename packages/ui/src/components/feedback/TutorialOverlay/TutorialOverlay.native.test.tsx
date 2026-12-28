import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Animated, BackHandler, Platform, Pressable, Text, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TutorialOverlay, TutorialTarget } from './index.native';
import type { TutorialOverlayProps, TutorialStep } from './index.native';
import { PT_BR_TUTORIAL_COPY } from '../../../pt-BR.feedback';
import { DEFAULT_UI_THEME } from '../../../tokens/theme';
import { bodyBleedHeight } from './TutorialOverlay.look.native';

// The system a test runs on: react-native-web says `web`, and a test that is a phone says so through a spy on this getter.
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return { ...actual, Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } } };
});

/** The frames asked for and not drawn yet: the test draws them, so nothing waits for a clock. */
const frames = new Map<number, FrameRequestCallback>();
let asked = 0;

/** react-native-web reads a view's layout from a ResizeObserver it makes once; this one is told by the test. */
const layout: { notify?: ResizeObserverCallback } = {};
class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

type Box = { x: number; y: number; width: number; height: number };
type Done = (x: number, y: number, width: number, height: number) => void;
const LAYER: Box = { x: 0, y: 0, width: 320, height: 640 };
const NEAR_TOP: Box = { x: 16, y: 40, width: 120, height: 40 };
const CARD = { width: 288, height: 200 };
/** The time handed to each frame; nothing here reads it. */
const FRAME_MS = 16;

/** A target the device answers for; `move` changes the answer from the next frame on. */
function fakeTarget(at: Box = NEAR_TOP) {
  const answer = { now: at };
  const measureInWindow = vi.fn((done: Done) => done(answer.now.x, answer.now.y, answer.now.width, answer.now.height));
  return { ref: { current: { measureInWindow } }, measureInWindow, move: (to: Box) => void Object.assign(answer, { now: to }) };
}

/** One frame, then the timer react-native-web answers `measureInWindow` and `onLayout` on. */
function drawFrame(): void {
  const due = [...frames.values()];
  frames.clear();
  act(() => due.forEach((run) => run(FRAME_MS)));
  act(() => void vi.advanceTimersByTime(1));
}

/** The card's own size, as a device's layout pass gives it. */
function layOutCard(step = 0, size = CARD): void {
  const card = screen.getByTestId(`tutorial-step-${step}`);
  Object.defineProperty(card, 'offsetWidth', { configurable: true, value: size.width });
  Object.defineProperty(card, 'offsetHeight', { configurable: true, value: size.height });
  act(() => layout.notify?.([{ target: card } as unknown as ResizeObserverEntry], {} as ResizeObserver));
  act(() => void vi.advanceTimersByTime(1));
}

/** Several views' sizes in one layout pass, by testID, as a device gives them. */
function layOut(sizes: Record<string, { width: number; height: number }>): void {
  const entries = Object.entries(sizes).map(([testID, size]) => {
    const view = screen.getByTestId(testID);
    Object.defineProperty(view, 'offsetWidth', { configurable: true, value: size.width });
    Object.defineProperty(view, 'offsetHeight', { configurable: true, value: size.height });
    return { target: view } as unknown as ResizeObserverEntry;
  });
  act(() => layout.notify?.(entries, {} as ResizeObserver));
  act(() => void vi.advanceTimersByTime(1));
}

/** Frames until the card is placed (or a few, for a card that never is). */
function settle(step = 0, size = CARD): void {
  drawFrame();
  layOutCard(step, size);
  drawFrame();
  drawFrame();
}

const stepsFor = (target: ReturnType<typeof fakeTarget>, more: Partial<TutorialStep> = {}): TutorialStep[] => [
  { id: 'mesas', title: 'Suas mesas', content: 'Toque numa mesa para abrir a Comanda 25 dela.', targetRef: target.ref, ...more },
  { id: 'caixa', title: 'O caixa', content: 'Feche o dia por aqui.', targetRef: target.ref },
  { id: 'fim', title: 'Pronto', content: 'Você já pode vender.', targetRef: target.ref },
];

function draw(props: Partial<TutorialOverlayProps> = {}, target = fakeTarget()) {
  const handlers = { onComplete: vi.fn(), onSkip: vi.fn(), onStepComplete: vi.fn() };
  const all = { copy: PT_BR_TUTORIAL_COPY, steps: stepsFor(target), ...handlers, ...props };
  const view = render(<TutorialOverlay {...all} />);
  return { ...handlers, target, view, rerender: (next: Partial<TutorialOverlayProps>) => view.rerender(<TutorialOverlay {...all} {...next} />) };
}

const card = (step = 0): HTMLElement => screen.getByTestId(`tutorial-step-${step}`);
const styleOf = (element: Element): CSSStyleDeclaration => getComputedStyle(element);
const press = (testID: string): void => void fireEvent.click(screen.getByTestId(testID));

beforeEach(() => {
  frames.clear();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('ResizeObserver', LayoutObserver);
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    asked += 1;
    frames.set(asked, run);
    return asked;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.dataset.testid === 'tutorial-overlay' ? new DOMRect(LAYER.x, LAYER.y, LAYER.width, LAYER.height) : new DOMRect(0, 0, 0, 0);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('TutorialOverlay (native)', () => {
  describe('what it draws', () => {
    it('draws nothing while inactive, or with no steps', () => {
      const { rerender } = draw({ active: false });
      expect(screen.queryAllByTestId('tutorial-overlay')).toHaveLength(0);
      rerender({ active: true, steps: [] });
      expect(screen.queryAllByTestId('tutorial-overlay')).toHaveLength(0);
    });

    it('keeps the card hidden until the target, the layer and the card have answered, then sets it below the target', () => {
      draw();
      expect(card().getAttribute('aria-hidden')).toBe('true');
      settle();
      expect(card().getAttribute('aria-hidden')).toBeNull();
      // Below a 40px-high target at y 40, by the 16px edge: 40 + 40 + 16; centred on it, then held 16 from the left edge.
      expect(styleOf(card()).top).toBe('96px');
      expect(styleOf(card()).left).toBe('16px');
      // The pulse grows past the target: the layer clips it, so the page never scrolls sideways.
      expect([styleOf(screen.getByTestId('tutorial-overlay')).overflowX, styleOf(screen.getByTestId('tutorial-overlay')).overflowY]).toEqual(['hidden', 'hidden']);
      expect(screen.getByTestId('tutorial-step-title').textContent).toBe('Suas mesas');
      expect(screen.getByTestId('tutorial-step-content').textContent).toContain('Comanda 25');
    });

    it('follows a target that moves, with no event of its own', () => {
      const { target } = draw();
      settle();
      target.move({ x: 16, y: 520, width: 120, height: 40 });
      drawFrame();
      // Now near the bottom, it goes above: 520 - 200 - 16.
      expect(styleOf(card()).top).toBe('304px');
    });

    it('keeps the card hidden for a key no TutorialTarget holds, as the web does for a selector that finds nothing', () => {
      draw({ steps: [{ id: 'x', title: 'Nada', content: 'Sem alvo.', target: 'ninguem' }] });
      settle();
      expect(card().getAttribute('aria-hidden')).toBe('true');
      expect(styleOf(card()).pointerEvents).toBe('none');
    });

    it('finds the target a TutorialTarget registers under its key, and forgets it once it unmounts', () => {
      vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
        if (this.dataset.testid === 'tutorial-overlay') return new DOMRect(0, 0, 320, 640);
        if (this.dataset.testid === 'vender') return new DOMRect(16, 40, 120, 40);
        return new DOMRect(0, 0, 0, 0);
      });
      const steps: TutorialStep[] = [{ id: 'v', title: 'Vender', content: 'Comece por aqui.', target: 'vender' }];
      const app = (held: boolean) => (
        <>
          {held ? (
            <TutorialTarget target="vender">
              <Text testID="vender">Vender</Text>
            </TutorialTarget>
          ) : null}
          <TutorialOverlay copy={PT_BR_TUTORIAL_COPY} steps={steps} />
        </>
      );
      const { rerender } = render(app(true));
      settle();
      expect(card().getAttribute('aria-hidden')).toBeNull();
      expect(styleOf(card()).top).toBe('96px');
      rerender(app(false));
      rerender(<TutorialOverlay key="again" copy={PT_BR_TUTORIAL_COPY} steps={steps} />);
      settle();
      expect(card().getAttribute('aria-hidden')).toBe('true');
    });

    it("rings the child's own box, not a column-wide one round it, and leaves the child's own ref working", () => {
      // A 105 px button in a 320 px column: the box round it would be 320 wide.
      vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
        if (this.dataset.testid === 'tutorial-overlay') return new DOMRect(0, 0, 320, 640);
        if (this.dataset.testid === 'vender') return new DOMRect(16, 40, 105, 40);
        return new DOMRect(0, 0, 320, 40);
      });
      const own = React.createRef<View>();
      const steps: TutorialStep[] = [{ id: 'v', title: 'Vender', content: 'Comece por aqui.', target: 'vender' }];
      render(
        <View testID="column">
          <TutorialTarget target="vender">
            <View ref={own} testID="vender" style={{ alignSelf: 'flex-start' }} />
          </TutorialTarget>
          <TutorialOverlay copy={PT_BR_TUTORIAL_COPY} steps={steps} variant="spotlight" />
        </View>,
      );
      settle();
      const held = screen.getByTestId('vender');
      expect(held.parentElement).toBe(screen.getByTestId('column'));
      expect(own.current).toBe(held);
      const ring = screen.getByTestId('tutorial-highlight');
      // The 8px clearance round the 105 × 40 button.
      expect([styleOf(ring).left, styleOf(ring).width]).toEqual(['8px', '121px']);
    });

    it('holds text, or more than one child, in a view its parent lays out, so a centred column keeps it centred', () => {
      render(
        <View testID="column" style={{ alignItems: 'center' }}>
          <TutorialTarget target="texto">Vender</TutorialTarget>
          <TutorialTarget target="dois">
            <Text>Vender</Text>
            <Text>Fechar</Text>
          </TutorialTarget>
        </View>,
      );
      const column = screen.getByTestId('column');
      const held = [...column.children] as HTMLElement[];
      expect(held.map((box) => box.textContent)).toEqual(['Vender', 'VenderFechar']);
      // No alignment of its own: the column's `alignItems: center` places each one.
      expect(held.map((box) => styleOf(box).alignSelf || 'auto')).toEqual(['auto', 'auto']);
      expect(styleOf(column).alignItems).toBe('center');
    });

    it('rings a child that keeps the ref to itself, held in a view of its own after the first commit', () => {
      // A plain React 19 function component: it is handed `ref` as a prop and never passes it on.
      function Plain(): React.JSX.Element {
        return <View testID="plain" />;
      }
      vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
        if (this.dataset.testid === 'tutorial-overlay') return new DOMRect(0, 0, 320, 640);
        const first = this.firstElementChild as HTMLElement | null;
        if (this.dataset.testid === 'plain' || first?.dataset.testid === 'plain') return new DOMRect(16, 40, 105, 40);
        return new DOMRect(0, 0, 0, 0);
      });
      const steps: TutorialStep[] = [{ id: 'p', title: 'Vender', content: 'Comece por aqui.', target: 'plain' }];
      render(
        <View testID="column">
          <TutorialTarget target="plain">
            <Plain />
          </TutorialTarget>
          <TutorialOverlay copy={PT_BR_TUTORIAL_COPY} steps={steps} variant="spotlight" />
        </View>,
      );
      settle();
      const wrapper = screen.getByTestId('plain').parentElement as HTMLElement;
      expect(wrapper.parentElement).toBe(screen.getByTestId('column'));
      expect(card().getAttribute('aria-hidden')).toBeNull();
      const ring = screen.getByTestId('tutorial-highlight');
      expect([styleOf(ring).left, styleOf(ring).width]).toEqual(['8px', '121px']);
    });

    it('rings the target for the spotlight and the highlight, and not for the tooltip or the modal', () => {
      const { rerender } = draw({ variant: 'spotlight' });
      settle();
      const ring = screen.getByTestId('tutorial-highlight');
      // The 8px clearance round the 120 × 40 target.
      expect([styleOf(ring).top, styleOf(ring).left, styleOf(ring).width, styleOf(ring).height]).toEqual(['32px', '8px', '136px', '56px']);
      expect(screen.getByTestId('tutorial-highlight-pulse')).toBeTruthy();
      rerender({ variant: 'highlight' });
      expect(screen.getByTestId('tutorial-highlight')).toBeTruthy();
      rerender({ variant: 'tooltip' });
      expect(screen.queryAllByTestId('tutorial-highlight')).toHaveLength(0);
      rerender({ variant: 'modal' });
      expect(screen.queryAllByTestId('tutorial-highlight')).toHaveLength(0);
    });

    it('takes the page’s presses unless allowClickThrough lets them through', () => {
      const { rerender } = draw();
      expect(styleOf(screen.getByTestId('tutorial-overlay')).pointerEvents).toBe('auto');
      rerender({ allowClickThrough: true });
      settle();
      // react-native-web writes `box-none` as a layer that takes nothing and children that take their own.
      expect(styleOf(screen.getByTestId('tutorial-overlay')).pointerEvents).toBe('none');
      expect(styleOf(card()).pointerEvents).toBe('auto');
    });

    it('shows the progress line and bar only with showProgress', () => {
      const { rerender } = draw();
      expect(screen.getByText('1 de 3')).toBeTruthy();
      expect(screen.getByTestId('tutorial-progress')).toBeTruthy();
      rerender({ showProgress: false });
      expect(screen.queryAllByText('1 de 3')).toHaveLength(0);
      expect(screen.queryAllByTestId('tutorial-progress')).toHaveLength(0);
    });
  });

  describe('moving through the tour', () => {
    it('goes forward and back, reports each finished step, and finishes on the last', () => {
      const { onStepComplete, onComplete } = draw();
      expect(screen.queryAllByTestId('tutorial-prev-button')).toHaveLength(0);
      press('tutorial-next-button');
      expect(onStepComplete).toHaveBeenCalledWith('mesas');
      expect(screen.getByTestId('tutorial-step-title').textContent).toBe('O caixa');
      press('tutorial-prev-button');
      expect(screen.getByTestId('tutorial-step-title').textContent).toBe('Suas mesas');
      press('tutorial-next-button');
      press('tutorial-next-button');
      expect(screen.getByTestId('tutorial-finish-button').textContent).toContain(PT_BR_TUTORIAL_COPY.finish);
      press('tutorial-finish-button');
      expect(onStepComplete).toHaveBeenLastCalledWith('fim');
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('writes "Finalizar" in the shared finish ink over the mint, not the primary’s white', () => {
      draw({ initialStep: 2 });
      const label = screen.getByText(PT_BR_TUTORIAL_COPY.finish);
      expect(styleOf(label).color).toBe('rgba(0, 0, 0, 0.87)');
    });

    it('keeps the focus in the card across Next and Back: the new card’s main button takes it once placed', () => {
      draw();
      settle(0);
      const next = screen.getByTestId('tutorial-next-button');
      act(() => {
        // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
        next.focus();
      });
      press('tutorial-next-button');
      settle(1);
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(screen.getByTestId('tutorial-next-button')).toHaveFocus();
      expect(screen.getByTestId('tutorial-step-title').textContent).toBe('O caixa');
      press('tutorial-next-button');
      settle(2);
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(screen.getByTestId('tutorial-finish-button')).toHaveFocus();
      press('tutorial-prev-button');
      settle(1);
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(screen.getByTestId('tutorial-next-button')).toHaveFocus();
    });

    it('leaves the focus where it is when the step moves from the page’s keys', () => {
      draw();
      settle(0);
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })));
      settle(1);
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(document.body).toHaveFocus();
    });

    it('carries the focus across an arrow pressed in the card: the new card’s main button takes it, as on the web', () => {
      draw();
      settle(0);
      const next = screen.getByTestId('tutorial-next-button');
      act(() => {
        // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
        next.focus();
      });
      fireEvent.keyDown(next, { key: 'ArrowRight' });
      settle(1);
      expect(screen.getByTestId('tutorial-step-title').textContent).toBe('O caixa');
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(screen.getByTestId('tutorial-next-button')).toHaveFocus();
      fireEvent.keyDown(screen.getByTestId('tutorial-next-button'), { key: 'ArrowLeft' });
      settle(0);
      expect(screen.getByTestId('tutorial-step-title').textContent).toBe('Suas mesas');
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(screen.getByTestId('tutorial-next-button')).toHaveFocus();
    });

    it('drops the carry when the tour closes: Finish, close and reopen leave the focus on the page', () => {
      const { rerender } = draw({ initialStep: 2 });
      settle(2);
      const finish = screen.getByTestId('tutorial-finish-button');
      act(() => {
        // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
        finish.focus();
      });
      press('tutorial-finish-button');
      // Closing unmounts the card, and the focus falls to the page with it.
      rerender({ active: false });
      rerender({ active: true });
      settle(2);
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(document.body).toHaveFocus();
    });

    it('drops the carry when the page’s keys move on: Next into a target nobody holds, then ArrowRight, leave the focus on the page', () => {
      const target = fakeTarget();
      const [first, , last] = stepsFor(target) as [TutorialStep, TutorialStep, TutorialStep];
      const steps: TutorialStep[] = [first, { id: 'nada', title: 'Em lugar nenhum', content: 'Este passo não tem onde ficar.', target: 'ninguem' }, last];
      draw({ steps }, target);
      settle(0);
      const next = screen.getByTestId('tutorial-next-button');
      act(() => {
        // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
        next.focus();
      });
      press('tutorial-next-button');
      drawFrame();
      drawFrame();
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })));
      settle(2);
      expect(screen.getByTestId('tutorial-step-title').textContent).toBe('Pronto');
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(document.body).toHaveFocus();
    });

    it('restarts from the first step, and cannot restart there', () => {
      draw();
      expect(screen.getByTestId('tutorial-restart-button').getAttribute('aria-disabled')).toBe('true');
      press('tutorial-next-button');
      press('tutorial-restart-button');
      expect(screen.getByTestId('tutorial-step-title').textContent).toBe('Suas mesas');
    });

    it('holds Next while a step requires its action, and says why', () => {
      const target = fakeTarget();
      const { onStepComplete } = draw({ steps: stepsFor(target, { requiresAction: true }) }, target);
      const next = screen.getByTestId('tutorial-next-button');
      expect(next.getAttribute('aria-disabled')).toBe('true');
      press('tutorial-next-button');
      expect(onStepComplete).not.toHaveBeenCalled();
    });

    it('skips with the skip button and the close button when allowSkip is on', () => {
      const { onSkip, rerender } = draw();
      expect(screen.queryAllByTestId('tutorial-close-button')).toHaveLength(0);
      rerender({ allowSkip: true });
      press('tutorial-close-button');
      press('tutorial-skip-button');
      expect(onSkip).toHaveBeenCalledTimes(2);
    });

    it('runs the step’s own action', () => {
      const onClick = vi.fn();
      const target = fakeTarget();
      draw({ steps: stepsFor(target, { action: { label: 'Abrir mesa', onClick } }) }, target);
      press('tutorial-action-button');
      expect(onClick).toHaveBeenCalledTimes(1);
    });
  });

  describe('Back and the keys', () => {
    it('skips on the device’s Back while shown, and lets Back go once it closes', () => {
      vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
      const remove = vi.fn();
      const add = vi.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
      const { onSkip, rerender } = draw();
      expect(add).toHaveBeenCalledWith('hardwareBackPress', expect.any(Function));
      const back = add.mock.calls[0]?.[1] as () => boolean;
      expect(back()).toBe(true);
      expect(onSkip).toHaveBeenCalledTimes(1);
      // Closing unmounts the card, and the focus falls to the page with it.
      rerender({ active: false });
      expect(remove).toHaveBeenCalled();
    });

    it('asks a browser for no Back, which react-native-web has not', () => {
      vi.spyOn(Platform, 'OS', 'get').mockReturnValue('web');
      const add = vi.spyOn(BackHandler, 'addEventListener');
      const { onSkip } = draw();
      expect(add).not.toHaveBeenCalled();
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
      expect(onSkip).toHaveBeenCalledTimes(1);
    });

    it('steps with the arrows and skips with Escape in a browser, and stops hearing them once closed', () => {
      const { onSkip, onStepComplete, rerender } = draw();
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })));
      expect(screen.getByTestId('tutorial-step-title').textContent).toBe('O caixa');
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' })));
      expect(screen.getByTestId('tutorial-step-title').textContent).toBe('Suas mesas');
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
      expect(onSkip).toHaveBeenCalledTimes(1);
      // Closing unmounts the card, and the focus falls to the page with it.
      rerender({ active: false });
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })));
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
      expect(onStepComplete).toHaveBeenCalledTimes(1);
      expect(onSkip).toHaveBeenCalledTimes(1);
    });

    it('hears no keys with allowKeyboardNavigation off', () => {
      const { onStepComplete } = draw({ allowKeyboardNavigation: false });
      act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })));
      expect(onStepComplete).not.toHaveBeenCalled();
    });
  });

  describe('the page blocked: the focus held in the card', () => {
    /** Tab (or Shift+Tab) where the focus is, heard by the page as a browser sends it. */
    /** Whether the browser may go on: false once the tour took the key (`preventDefault`). */
    const tab = (shiftKey = false, more: { ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean } = {}): boolean => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Tab', shiftKey, ...more });
    const focusOn = (testID: string): void => {
      const control = screen.getByTestId(testID);
      act(() => {
        // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
        control.focus();
      });
    };

    it('takes Tab past the card’s last control back to its first, and Shift+Tab before its first to its last', () => {
      draw({ allowSkip: true });
      settle(0);
      focusOn('tutorial-next-button');
      expect(tab()).toBe(false);
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(screen.getByTestId('tutorial-close-button')).toHaveFocus();
      expect(tab(true)).toBe(false);
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(screen.getByTestId('tutorial-next-button')).toHaveFocus();
    });

    it('wraps Tab round the card with its title and close in the scrolling body: close is still its first stop', () => {
      draw({ allowSkip: true });
      settle(0);
      const body = screen.getByTestId('tutorial-step-body');
      expect(body.contains(screen.getByTestId('tutorial-step-title'))).toBe(true);
      expect(body.contains(screen.getByTestId('tutorial-close-button'))).toBe(true);
      focusOn('tutorial-next-button');
      expect(tab()).toBe(false);
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(screen.getByTestId('tutorial-close-button')).toHaveFocus();
      // From close, the body's first stop, Tab goes on to Skip in the controls and is left to the browser.
      expect(tab()).toBe(true);
      expect(tab(true)).toBe(false);
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(screen.getByTestId('tutorial-next-button')).toHaveFocus();
    });

    it('brings a focus left on the page back into the card at the first Tab', () => {
      draw({ allowSkip: true });
      settle(0);
      tab();
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(screen.getByTestId('tutorial-close-button')).toHaveFocus();
    });

    it('leaves a Tab between two of the card’s controls, and Ctrl+Tab to the browser', () => {
      draw({ allowSkip: true });
      settle(0);
      focusOn('tutorial-skip-button');
      expect(tab()).toBe(true);
      expect(tab(true)).toBe(true);
      focusOn('tutorial-next-button');
      expect(tab(false, { ctrlKey: true })).toBe(true);
      expect(tab(false, { altKey: true })).toBe(true);
      expect(tab(false, { metaKey: true })).toBe(true);
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(screen.getByTestId('tutorial-next-button')).toHaveFocus();
    });

    it('leaves Tab to the browser while the card is not placed yet', () => {
      draw();
      drawFrame();
      expect(card()).toHaveAttribute('aria-hidden', 'true');
      expect(tab()).toBe(true);
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(document.body).toHaveFocus();
    });

    it('holds nothing when presses go through to the page, or when the step waits on the page', () => {
      const { rerender } = draw({ allowSkip: true, allowClickThrough: true });
      settle(0);
      focusOn('tutorial-next-button');
      expect(tab()).toBe(true);
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(screen.getByTestId('tutorial-next-button')).toHaveFocus();
      const target = fakeTarget();
      rerender({ allowClickThrough: false, steps: stepsFor(target, { requiresAction: true }) });
      settle(0);
      focusOn('tutorial-close-button');
      expect(tab(true)).toBe(true);
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(screen.getByTestId('tutorial-close-button')).toHaveFocus();
    });

    it('lets Tab go again once the same tour stops blocking: presses let through, or a step that waits on the page', () => {
      const target = fakeTarget();
      const { rerender } = draw({ allowSkip: true }, target);
      settle(0);
      focusOn('tutorial-next-button');
      expect(tab()).toBe(false);
      rerender({ allowClickThrough: true });
      focusOn('tutorial-next-button');
      expect(tab()).toBe(true);
      rerender({ allowClickThrough: false });
      focusOn('tutorial-next-button');
      expect(tab()).toBe(false);
      rerender({ steps: stepsFor(target, { requiresAction: true }) });
      focusOn('tutorial-close-button');
      expect(tab(true)).toBe(true);
    });

    it('gives the focus back to what opened the tour once it closes', () => {
      const app = (active: boolean) => (
        <>
          <Pressable testID="tour-opener" role="button">
            <Text>Ver o tour</Text>
          </Pressable>
          <TutorialOverlay copy={PT_BR_TUTORIAL_COPY} steps={stepsFor(fakeTarget())} active={active} allowSkip />
        </>
      );
      const { rerender } = render(app(false));
      focusOn('tour-opener');
      rerender(app(true));
      settle(0);
      focusOn('tutorial-skip-button');
      press('tutorial-skip-button');
      rerender(app(false));
      // eslint-disable-next-line test-flakiness/no-focus-check -- the clock is stopped and each frame is drawn by hand: the focus moves in the same task, and a wait would hang.
      expect(screen.getByTestId('tour-opener')).toHaveFocus();
    });
  });

  describe('a short screen and the arrow', () => {
    it('is never taller than the room below its target, and scrolls its body there', () => {
      draw();
      settle(0);
      // The 560px under the target (its bottom at 80 on a 640px layer) less 16 on each side.
      expect(styleOf(card()).maxHeight).toBe('528px');
      expect(card().contains(screen.getByTestId('tutorial-step-body'))).toBe(true);
      expect(card().contains(screen.getByTestId('tutorial-step-content'))).toBe(true);
      expect(screen.getByTestId('tutorial-step-body').contains(screen.getByTestId('tutorial-next-button'))).toBe(false);
    });

    it('keeps room inside the body’s clip for a focus ring and the current dot’s scale, with its content where it was', () => {
      const target = fakeTarget();
      draw({ allowSkip: true, steps: stepsFor(target, { action: { label: 'Conferir agora', onClick: vi.fn() } }) }, target);
      settle(0);
      const body = screen.getByTestId('tutorial-step-body');
      const content = body.firstElementChild as HTMLElement;
      expect(content.contains(screen.getByTestId('tutorial-action-button'))).toBe(true);
      expect(content.contains(screen.getByTestId('tutorial-close-button'))).toBe(true);
      // 4px: the ring's 2px offset and 2px width; the 8px dot at 1.5 overflows its box by 2.
      // 12px at the top and the end: the close button sits 8px out of the title's row there, and its ring 4 past that.
      const bleed = { Top: 12, Right: 12, Bottom: 4, Left: 4 } as const;
      for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
        expect(styleOf(body)[`margin${side}`]).toBe(`-${bleed[side]}px`);
        expect(styleOf(content)[`padding${side}`]).toBe(`${bleed[side]}px`);
      }
      const close = screen.getByTestId('tutorial-close-button').parentElement as HTMLElement;
      expect([styleOf(close).marginTop, styleOf(close).marginRight]).toEqual(['-8px', '-8px']);
    });

    it('keeps a card too tall for either side of its target beside it, at the room there, and aims the arrow at it', () => {
      // A 260px target from y 180: 180px above it and 200px below, and the card is 200px tall.
      draw({}, fakeTarget({ x: 16, y: 180, width: 120, height: 260 }));
      settle(0);
      // Below, where the room is: 168px tall, from 16 under the target's bottom (440) to 16 short of the layer's.
      expect(styleOf(card()).maxHeight).toBe('168px');
      expect(styleOf(card()).top).toBe('456px');
      // The arrow on the card's top edge, under the target's centre (x 76, the card's left 16).
      expect(styleOf(screen.getByTestId('tutorial-arrow')).left).toBe('54px');
    });

    it('keeps Próximo inside a 380px layer when no side of the target has room for the card’s header and footer', () => {
      // The ShortScreen story at 320×380: "Caixa" across the layer at y 90–148, 200px below it and 58 above.
      const short: Box = { x: 0, y: 0, width: 320, height: 380 };
      vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
        return this.dataset.testid === 'tutorial-overlay' ? new DOMRect(short.x, short.y, short.width, short.height) : new DOMRect(0, 0, 0, 0);
      });
      draw({}, fakeTarget({ x: 16, y: 90, width: 288, height: 58 }));
      drawFrame();
      // A 360px card whose body is 80 of it: 280px of title and controls, and a line of the body, must stay in reach.
      layOut({ 'tutorial-step-0': { width: 288, height: 360 }, 'tutorial-step-body': { width: 240, height: 80 } });
      drawFrame();
      drawFrame();
      const top = parseFloat(styleOf(card()).top);
      const maxHeight = parseFloat(styleOf(card()).maxHeight);
      // Capped at the layer less both clearances and held 16 from its top: over the target, every control on the screen.
      expect(maxHeight).toBe(348);
      expect(top).toBe(16);
      expect(top + maxHeight).toBeLessThanOrEqual(short.height - 16);
      expect(card().contains(screen.getByTestId('tutorial-next-button'))).toBe(true);
      expect(screen.getByTestId('tutorial-step-body').contains(screen.getByTestId('tutorial-next-button'))).toBe(false);
      // Over its target, the card points at nothing.
      expect(screen.queryAllByTestId('tutorial-arrow')).toHaveLength(0);
      // Laid out again at its cap, the body squeezed to 68: it stays where it is.
      layOut({ 'tutorial-step-0': { width: 288, height: 348 }, 'tutorial-step-body': { width: 240, height: 68 } });
      drawFrame();
      expect([styleOf(card()).top, styleOf(card()).maxHeight]).toEqual(['16px', '348px']);
    });

    describe('a layer whose height changes', () => {
      // The ShortScreen story's card: 280px of title and controls round an 80px body, 360 in all.
      const CHROME = 280;
      const NATURAL = { card: 360, body: 80 };
      const layerOf = (height: number): void => {
        vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
          return this.dataset.testid === 'tutorial-overlay' ? new DOMRect(0, 0, 320, height) : new DOMRect(0, 0, 0, 0);
        });
      };
      /** The card as a device lays it out at its cap now: no taller than it, its body taking the squeeze down to 0. */
      const atCap = (): { card: number; body: number } => {
        const cap = parseFloat(styleOf(card()).maxHeight);
        if (Number.isNaN(cap) || cap >= NATURAL.card) return NATURAL;
        return { card: cap, body: Math.max(0, cap - CHROME) };
      };
      /** One layout pass at the cap, the card's and the body's reported together, then the frames after it. */
      const layOutAtCap = (): void => {
        const now = atCap();
        layOut({ 'tutorial-step-0': { width: 288, height: now.card }, 'tutorial-step-body': { width: 240, height: now.body } });
        drawFrame();
        drawFrame();
      };
      const expectEveryControlInReach = (layer: number): void => {
        const top = parseFloat(styleOf(card()).top);
        const maxHeight = parseFloat(styleOf(card()).maxHeight);
        // The card inside the layer, and room in it for a line of the body past the title and the controls.
        expect(top).toBeGreaterThanOrEqual(16);
        expect(top + Math.min(maxHeight, NATURAL.card)).toBeLessThanOrEqual(layer - 16);
        expect(Math.min(maxHeight, NATURAL.card) - CHROME).toBeGreaterThan(0);
        expect(card().contains(screen.getByTestId('tutorial-next-button'))).toBe(true);
        expect(card().contains(screen.getByTestId('tutorial-step-indicators'))).toBe(true);
        expect(screen.getByTestId('tutorial-step-body').contains(screen.getByTestId('tutorial-next-button'))).toBe(false);
      };

      it('gives the body room again once a 320×300 layer grows to 320×420, with the card’s layout first, alone', () => {
        layerOf(300);
        draw({}, fakeTarget({ x: 16, y: 90, width: 288, height: 58 }));
        drawFrame();
        // A device's first pass reports the card before its body has been laid out.
        layOut({ 'tutorial-step-0': { width: 288, height: NATURAL.card } });
        drawFrame();
        drawFrame();
        for (let pass = 0; pass < 3; pass += 1) layOutAtCap();
        // 300px holds no card of 280px of controls: it takes the layer less both clearances, over the target.
        expect(styleOf(card()).maxHeight).toBe('268px');
        layerOf(420);
        drawFrame();
        for (let pass = 0; pass < 3; pass += 1) layOutAtCap();
        // 240px below "Caixa" is short of 280: the card takes the layer less both clearances, whole at 360px, 16 off the layer's bottom.
        expect([styleOf(card()).top, styleOf(card()).maxHeight]).toEqual(['44px', '388px']);
        expect(atCap()).toEqual(NATURAL);
        expectEveryControlInReach(420);
      });

      it('caps the card for its controls when its layout reports before its body’s, in passes of their own', () => {
        layerOf(380);
        draw({}, fakeTarget({ x: 16, y: 90, width: 288, height: 58 }));
        drawFrame();
        layOut({ 'tutorial-step-0': { width: 288, height: NATURAL.card } });
        drawFrame();
        layOut({ 'tutorial-step-body': { width: 240, height: NATURAL.body } });
        drawFrame();
        drawFrame();
        for (let pass = 0; pass < 3; pass += 1) layOutAtCap();
        expect([styleOf(card()).top, styleOf(card()).maxHeight]).toEqual(['16px', '348px']);
        expectEveryControlInReach(380);
      });

      it('settles back below its target once the layer grows to a phone’s height', () => {
        layerOf(300);
        draw({}, fakeTarget({ x: 16, y: 90, width: 288, height: 58 }));
        drawFrame();
        layOut({ 'tutorial-step-0': { width: 288, height: NATURAL.card } });
        drawFrame();
        for (let pass = 0; pass < 3; pass += 1) layOutAtCap();
        layerOf(640);
        drawFrame();
        for (let pass = 0; pass < 3; pass += 1) layOutAtCap();
        // 460px below "Caixa" (its bottom at 148) holds the whole card, 16 under it, with its arrow.
        expect([styleOf(card()).top, styleOf(card()).maxHeight]).toEqual(['164px', '460px']);
        expect(screen.getAllByTestId('tutorial-arrow')).toHaveLength(1);
        expectEveryControlInReach(640);
      });
    });

    describe('a title that wraps to five lines on a 320px-wide layer', () => {
      // The ShortScreen story's first step at 320 wide, as a device lays it out: the card's 24px padding above and
      // below, a 160px title (five 32px lines) and the 16px gap under it, 156px of text, action and dots, then the
      // 16px gap and a 40px row of controls.
      const SIZES = { padding: 48, gap: 16, title: 160, text: 156, controls: 40 } as const;
      const LONG_TITLE = 'Toque no Caixa para abrir o dia, lançar sangrias e suprimentos e fechar tudo no fim';
      const layerOf = (height: number): void => {
        vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
          return this.dataset.testid === 'tutorial-overlay' ? new DOMRect(0, 0, 320, height) : new DOMRect(0, 0, 0, 0);
        });
      };
      const inBody = (testID: string): boolean => screen.getByTestId('tutorial-step-body').contains(screen.getByTestId(testID));
      /** The card at its cap as a device lays it out: what is not in the scrolling body keeps its height, the body takes the squeeze. */
      const laidOut = (): { card: number; body: number; scrolled: number } => {
        const title = SIZES.title + SIZES.gap;
        const fixed = SIZES.padding + SIZES.gap + SIZES.controls + (inBody('tutorial-step-title') ? 0 : title);
        const scrolled = SIZES.text + (inBody('tutorial-step-title') ? title : 0);
        const cap = parseFloat(styleOf(card()).maxHeight);
        const height = Number.isNaN(cap) ? fixed + scrolled : Math.min(fixed + scrolled, cap);
        return { card: height, body: Math.max(0, height - fixed), scrolled };
      };
      const layOutAsADevice = (): void => {
        for (let pass = 0; pass < 3; pass += 1) {
          const now = laidOut();
          // A device's body frame includes its negative margins (12 above, 4 below): `bodyBleedHeight`, 16 here, more
          // than the room it takes in the card.
          const bodyFrame = now.body + bodyBleedHeight(DEFAULT_UI_THEME);
          layOut({ 'tutorial-step-0': { width: 288, height: now.card }, 'tutorial-step-body': { width: 240, height: bodyFrame } });
          drawFrame();
          drawFrame();
        }
      };
      const drawTheStep = (): void => {
        const target = fakeTarget({ x: 16, y: 90, width: 288, height: 58 });
        draw({ allowSkip: true, steps: stepsFor(target, { title: LONG_TITLE, action: { label: 'Abrir o caixa', onClick: vi.fn() } }) }, target);
        drawFrame();
      };
      const expectTheStepInReach = (layer: number): void => {
        const top = parseFloat(styleOf(card()).top);
        const now = laidOut();
        // The card inside the layer, 16 from either edge.
        expect(top).toBeGreaterThanOrEqual(16);
        expect(top + now.card).toBeLessThanOrEqual(layer - 16);
        // A body with room for a line of text at least, which scrolls to the text, the action, the dots and the close.
        expect(now.body).toBeGreaterThanOrEqual(20);
        for (const testID of ['tutorial-step-title', 'tutorial-close-button', 'tutorial-step-content', 'tutorial-action-button', 'tutorial-step-indicators']) {
          expect(inBody(testID)).toBe(true);
        }
        // Next and Skip in the row that stays in the card, outside the scroll.
        for (const testID of ['tutorial-next-button', 'tutorial-skip-button']) {
          expect(card().contains(screen.getByTestId(testID))).toBe(true);
          expect(inBody(testID)).toBe(false);
        }
      };

      it('scrolls the title with the text in a 320×300 layer, so the body keeps room for the step', () => {
        layerOf(300);
        drawTheStep();
        layOutAsADevice();
        // No side of "Caixa" holds the controls and a line: the layer less both clearances, over the target.
        expect([styleOf(card()).top, styleOf(card()).maxHeight]).toEqual(['16px', '268px']);
        // 268 less the padding, the gap and the controls: 164px of the title and the text, scrolling over 332.
        expect(laidOut()).toEqual({ card: 268, body: 164, scrolled: 332 });
        expectTheStepInReach(300);
      });

      it('keeps that room when a 320×420 layer shrinks to 320×300', () => {
        layerOf(420);
        drawTheStep();
        layOutAsADevice();
        // 240px below "Caixa" now holds the controls and a line: the card goes there, with its arrow.
        expect([styleOf(card()).top, styleOf(card()).maxHeight]).toEqual(['164px', '240px']);
        expect(screen.getAllByTestId('tutorial-arrow')).toHaveLength(1);
        expectTheStepInReach(420);
        layerOf(300);
        drawFrame();
        layOutAsADevice();
        expect([styleOf(card()).top, styleOf(card()).maxHeight]).toEqual(['16px', '268px']);
        expect(laidOut().body).toBe(164);
        expectTheStepInReach(300);
      });
    });

    describe('a card the edge pulls over a small target', () => {
      // The ShortScreen story with its title in the scrolling body: 104px of padding, gaps and controls round a 332px body.
      const CHROME = 104;
      const NATURAL = 436;
      /** "Caixa" on the right of the story's page, and a target as small on its left. */
      const CAIXA = (layerWidth: number): Box => ({ x: layerWidth - 75, y: 107, width: 42, height: 24 });
      const ON_THE_LEFT: Box = { x: 32, y: 107, width: 42, height: 24 };
      const layerOf = (width: number, height: number): void => {
        vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
          return this.dataset.testid === 'tutorial-overlay' ? new DOMRect(0, 0, width, height) : new DOMRect(0, 0, 0, 0);
        });
      };
      /** Three layout passes at the card's cap, as a device gives them: the body takes the squeeze. */
      const layOutAtCap = (width: number): void => {
        for (let pass = 0; pass < 3; pass += 1) {
          const cap = parseFloat(styleOf(card()).maxHeight);
          const height = Number.isNaN(cap) ? NATURAL : Math.min(NATURAL, cap);
          layOut({ 'tutorial-step-0': { width: width - 32, height }, 'tutorial-step-body': { width: width - 80, height: height - CHROME } });
          drawFrame();
          drawFrame();
        }
      };
      const drawOn = (layer: { width: number; height: number }, at: Box): void => {
        layerOf(layer.width, layer.height);
        draw({}, fakeTarget(at));
        drawFrame();
        layOutAtCap(layer.width);
      };
      /** The card's box as drawn: its place and its cap. */
      const cardBox = (): { top: number; left: number; bottom: number } => {
        const top = parseFloat(styleOf(card()).top);
        return { top, left: parseFloat(styleOf(card()).left), bottom: top + Math.min(NATURAL, parseFloat(styleOf(card()).maxHeight)) };
      };
      /** Whether the card, as wide as the layer less both clearances, lies over any of the target. */
      const covers = (at: Box, width: number): boolean => {
        const box = cardBox();
        const right = box.left + width - 32;
        return box.left < at.x + at.width && at.x < right && box.top < at.y + at.height && at.y < box.bottom;
      };

      it.each([
        ['320×300, "Caixa" on the right', { width: 320, height: 300 }, CAIXA(320)],
        ['390×300, "Caixa" on the right', { width: 390, height: 300 }, CAIXA(390)],
        ['320×340, "Caixa" on the right', { width: 320, height: 340 }, CAIXA(320)],
        ['320×300, a target on the left', { width: 320, height: 300 }, ON_THE_LEFT],
      ])('draws no arrow at %s, where the card is clamped over its target', (_, layer, at) => {
        drawOn(layer, at);
        expect(covers(at, layer.width)).toBe(true);
        expect(screen.queryAllByTestId('tutorial-arrow')).toHaveLength(0);
      });

      it('drops the arrow once a 320×420 layer shrinks to 320×300 and the card goes over its target', () => {
        drawOn({ width: 320, height: 420 }, CAIXA(320));
        expect(covers(CAIXA(320), 320)).toBe(false);
        expect(screen.getAllByTestId('tutorial-arrow')).toHaveLength(1);
        layerOf(320, 300);
        drawFrame();
        layOutAtCap(320);
        expect(covers(CAIXA(320), 320)).toBe(true);
        expect(screen.queryAllByTestId('tutorial-arrow')).toHaveLength(0);
      });

      it.each([
        ['320×568', { width: 320, height: 568 }],
        ['390×640', { width: 390, height: 640 }],
      ])('still draws the arrow at %s, on the card’s top edge under the target’s centre', (_, layer) => {
        const at = CAIXA(layer.width);
        drawOn(layer, at);
        // Below "Caixa" (its bottom at 131), 16 under it, off the target.
        expect(cardBox().top).toBe(147);
        expect(covers(at, layer.width)).toBe(false);
        const arrow = styleOf(screen.getByTestId('tutorial-arrow'));
        expect(arrow.top).toBe('-7px');
        // The arrow's 12px square centred on the target's centre, along the card from its left.
        expect(cardBox().left + parseFloat(arrow.left) + 6).toBe(at.x + at.width / 2);
      });
    });

    it('keeps the arrow the theme’s corner rounding and one arrow inside the card when the target is past its corner', () => {
      // An 8px target at the layer's left edge: its centre (4) is left of the card (16); the arrow stops 4 + 12 in.
      draw({}, fakeTarget({ x: 0, y: 40, width: 8, height: 40 }));
      settle(0);
      expect(styleOf(screen.getByTestId('tutorial-arrow')).left).toBe('10px');
    });

    it('runs the arrow down the card’s side at the target’s centre on the left and on the right', () => {
      // A 100px card beside a 40px target at y 300: the card from 270, the target's centre 50 down it, the arrow from 44.
      const card100 = { width: 100, height: 100 };
      const right = fakeTarget({ x: 16, y: 300, width: 40, height: 40 });
      const onRight = draw({ steps: stepsFor(right, { position: 'right' }) }, right);
      settle(0, card100);
      expect(styleOf(screen.getByTestId('tutorial-arrow')).top).toBe('44px');
      onRight.view.unmount();
      const left = fakeTarget({ x: 260, y: 300, width: 40, height: 40 });
      draw({ steps: stepsFor(left, { position: 'left' }) }, left);
      settle(0, card100);
      expect(styleOf(screen.getByTestId('tutorial-arrow')).top).toBe('44px');
    });

    it('points the arrow at the target’s centre, not the card’s', () => {
      draw();
      settle(0);
      // The target's centre is at x 76 and the card's left at 16: the arrow's centre 60 along, its 12px square from 54.
      const arrow = screen.getByTestId('tutorial-arrow');
      expect(arrow).toBe(card().firstElementChild);
      expect(styleOf(arrow).left).toBe('54px');
    });
  });

  describe('cleanup', () => {
    it('asks for no more frames once closed: the measuring, the pulse and the float all stop', () => {
      const { rerender } = draw({ variant: 'spotlight' });
      settle();
      expect(frames.size).toBeGreaterThan(0);
      // Closing unmounts the card, and the focus falls to the page with it.
      rerender({ active: false });
      expect(frames.size).toBe(0);
    });

    it('starts the float only with animated on, and stops it and the fade once closed', async () => {
      const stopped = vi.fn();
      const watch = (made: Animated.CompositeAnimation): Animated.CompositeAnimation => {
        const stop = made.stop.bind(made);
        return Object.assign(made, { stop: () => (stopped(), stop()) });
      };
      const realLoop = Animated.loop;
      const realTiming = Animated.timing;
      const loop = vi.spyOn(Animated, 'loop').mockImplementation((...args) => watch(realLoop(...args)));
      vi.spyOn(Animated, 'timing').mockImplementation((...args) => watch(realTiming(...args)));
      const still = draw({ animated: false });
      settle();
      expect(loop).not.toHaveBeenCalled();
      still.view.unmount();
      // The fade alone.
      expect(stopped).toHaveBeenCalledTimes(1);
      stopped.mockClear();
      const moving = draw();
      // The reduced-motion answer arrives a tick after mount.
      await act(async () => undefined);
      settle();
      expect(loop).toHaveBeenCalledTimes(1);
      moving.rerender({ active: false });
      // The fade, and the float.
      expect(stopped).toHaveBeenCalledTimes(2);
    });

    it('turns the float on and off with animated on a tour already shown', async () => {
      const stopped = vi.fn();
      const realLoop = Animated.loop;
      const loop = vi.spyOn(Animated, 'loop').mockImplementation((...args) => {
        const made = realLoop(...args);
        const stop = made.stop.bind(made);
        return Object.assign(made, { stop: () => (stopped(), stop()) });
      });
      const tour = draw({ animated: false });
      await act(async () => undefined);
      settle();
      expect(loop).not.toHaveBeenCalled();
      expect(() => tour.rerender({ animated: true })).not.toThrow();
      expect(loop).toHaveBeenCalledTimes(1);
      expect(() => tour.rerender({ animated: false })).not.toThrow();
      expect(stopped).toHaveBeenCalledTimes(1);
      tour.rerender({ animated: true });
      expect(loop).toHaveBeenCalledTimes(2);
      expect(card().getAttribute('aria-hidden')).toBeNull();
    });

    it('keeps the card still for a person who asked for less motion', async () => {
      vi.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
      const loop = vi.spyOn(Animated, 'loop');
      draw();
      await act(async () => undefined);
      settle();
      expect(card().getAttribute('aria-hidden')).toBeNull();
      expect(loop).not.toHaveBeenCalled();
    });
  });
});
