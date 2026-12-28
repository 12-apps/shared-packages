import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { ToastCard, ToastFrame, ToastLane, ToastLayer } from './index.native';

const noop = (): void => undefined;
const styleOf = (element: Element): CSSStyleDeclaration => window.getComputedStyle(element);

/** `onLayout` under react-native-web is one shared observer and the element's offset box; jsdom lays nothing out. */
const layout: { notify?: ResizeObserverCallback } = {};
class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function layOut(element: Element, width: number, height: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
  act(() => layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver));
}

/** Lays card `at` out: 288 wide, a text 300 tall, and `sentence` px left for it. */
function layCard(at: number, sentence: number): HTMLElement {
  const words = screen.getAllByTestId('toast-words')[at] as HTMLElement;
  const [box, text] = [words.parentElement as HTMLElement, screen.getAllByTestId('toast-message')[at] as HTMLElement];
  const buttons = screen.getAllByTestId('toast-close')[at]?.parentElement as HTMLElement;
  layOut(box.parentElement as HTMLElement, 288, 200);
  layOut(buttons, 84, 40);
  layOut(text.parentElement as HTMLElement, 250, 300);
  layOut(box, 288, sentence);
  return words;
}

const toasts = (count: number): React.JSX.Element => (
  <ToastLane>
    {Array.from({ length: count }, (_, at) => (
      <ToastFrame key={at} role="status" onPause={noop} onResume={noop}>
        <ToastCard title="Erro" message="Sem internet" severity="error" actions={[]} dismissible dismissLabel="Fechar" onAction={noop} onClose={noop} />
      </ToastFrame>
    ))}
  </ToastLane>
);

describe('a card on a screen too short for it (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('has its words named, scrolled and reached by a keyboard only while they do not fit', async () => {
    render(toasts(1));
    const words = screen.getByTestId('toast-words');
    expect(styleOf(words).overflowY).toBe('hidden');
    expect(words).not.toHaveAttribute('tabindex');

    layCard(0, 120);
    await waitFor(() => expect(words).toHaveAttribute('tabindex', '0'));
    expect(screen.getByRole('group', { name: 'Erro. Sem internet' })).toBe(words);
    expect(styleOf(words).overflowY).toBe('auto');

    layCard(0, 308);
    await waitFor(() => expect(words).not.toHaveAttribute('tabindex'));
    expect(screen.queryByRole('group')).toBeNull();
    expect(styleOf(words).overflowY).toBe('hidden');
  });

  // 16 of the card and 48 of the sentence, taller than the buttons beside it.
  it('gives way down to its buttons beside others, and all the way alone', async () => {
    const { rerender } = render(toasts(2));
    const looks = () => screen.getAllByRole('status').map((frame) => [styleOf(frame).flexShrink, styleOf(frame).minHeight]);
    expect(looks().map(([shrink]) => shrink)).toEqual(['0', '0']);
    layCard(0, 120);
    layCard(1, 120);
    await waitFor(() => expect(looks()).toEqual([['1', '64px'], ['1', '64px']]));
    rerender(toasts(1));
    expect(looks()).toEqual([['1', '0px']]);
  });

  it('is in a lane over the bar no taller than the screen, whose oldest toasts leave first', () => {
    render(<ToastLayer edge="bottom" testId="lane">{toasts(2)}</ToastLayer>);
    const lane = screen.getByTestId('lane');
    expect(styleOf(lane.parentElement as HTMLElement).maxHeight).toBe('100%');
    expect(styleOf(lane.firstElementChild as HTMLElement).justifyContent).toBe('flex-end');
  });
});
