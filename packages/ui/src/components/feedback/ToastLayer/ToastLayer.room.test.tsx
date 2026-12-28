import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastCard } from './ToastCard';
import { ToastFrame, ToastLane, ToastLayer } from './ToastLayer';

const noop = (): void => undefined;
const byId = (id: string): HTMLElement => screen.getByTestId(id);

/** What each box of the card measures; jsdom lays nothing out. */
const sizes = { row: [288, 200], sentence: [288, 120], text: [250, 300], buttons: [84, 40] };
const partOf = (element: Element): keyof typeof sizes | null => {
  if (element.matches('[data-severity]')) return 'row';
  if (element.matches('[data-severity] > :first-child')) return 'sentence';
  if (element.matches('[data-testid="toast-message"]')) return 'text';
  return element.matches('[data-severity] > :last-child') ? 'buttons' : null;
};

const toasts = (count: number): React.JSX.Element => (
  <ToastLane>
    {Array.from({ length: count }, (_, at) => (
      <ToastFrame key={at} role="status" onPause={noop} onResume={noop}>
        <ToastCard message="Sem internet" severity="error" actions={[]} dismissible dismissLabel="Fechar" onAction={noop} onClose={noop} />
      </ToastFrame>
    ))}
  </ToastLane>
);

describe('a card on a screen too short for it', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function read(this: HTMLElement) {
      const part = partOf(this);
      const [width, height] = part === null ? [0, 0] : sizes[part];
      return { width, height } as DOMRect;
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('has its words named and reached by a keyboard while they scroll', () => {
    render(toasts(1));
    const words = screen.getByRole('group', { name: 'Sem internet' });
    expect(words).toContainElement(byId('toast-message'));
    expect(words).toHaveAttribute('tabindex', '0');
    expect(getComputedStyle(words).overflowY).toBe('auto');
  });

  it('has no stop for the keyboard while the words fit', () => {
    sizes.sentence = [288, 308];
    render(toasts(1));
    sizes.sentence = [288, 120];
    expect(screen.queryByRole('group')).toBeNull();
    expect(byId('toast-message').parentElement).not.toHaveAttribute('tabindex');
  });

  // 16 of the card, 48 of the sentence and 40 of the buttons beside it.
  it('gives way down to its buttons beside others, and all the way alone', () => {
    const { rerender } = render(toasts(2));
    const floors = () => screen.getAllByRole('status').map((frame) => getComputedStyle(frame).minHeight);
    expect(floors()).toEqual(['64px', '64px']);
    rerender(toasts(1));
    expect(floors()).toEqual(['0']);
  });

  it('gives its frame back when it leaves it', () => {
    const frame = (body: React.ReactNode) => <ToastFrame role="status" onPause={noop} onResume={noop}>{body}</ToastFrame>;
    const card = <ToastCard message="Sem internet" severity="error" actions={[]} dismissible dismissLabel="Fechar" onAction={noop} onClose={noop} />;
    const { rerender } = render(frame(card));
    expect(getComputedStyle(screen.getByRole('status')).display).toBe('flex');
    rerender(frame('Enviando'));
    expect(getComputedStyle(screen.getByRole('status')).display).not.toBe('flex');
    expect(getComputedStyle(screen.getByRole('status')).flexShrink).toBe('0');
  });

  // 192 of the sentence, 12 of the gap and 84 of the buttons.
  it.each([[288, 'row'], [287, 'column']])('in a row %i wide lays its buttons out in a %s with the sentence', (width, direction) => {
    sizes.row = [width, 200];
    const { container } = render(toasts(1));
    sizes.row = [288, 200];
    expect(getComputedStyle(container.querySelector('[data-severity]') as Element).flexDirection).toBe(direction);
  });

  it('is laid out afresh when its buttons come, and at a larger text size', () => {
    const card = (dismissible: boolean) => (
      <ToastCard message="Sem internet" severity="error" actions={[]} dismissible={dismissible} dismissLabel="Fechar" onAction={noop} onClose={noop} />
    );
    sizes.row = [287, 200];
    const { container, rerender } = render(card(false));
    const direction = () => getComputedStyle(container.querySelector('[data-severity]') as Element).flexDirection;
    expect(direction()).toBe('row');
    rerender(card(true));
    expect(direction()).toBe('column');

    sizes.row = [400, 200];
    rerender(card(false));
    rerender(card(true));
    expect(direction()).toBe('row');
    // The same words need twice the room at twice the text size.
    document.documentElement.style.fontSize = '32px';
    rerender(card(false));
    rerender(card(true));
    expect(direction()).toBe('column');
    document.documentElement.style.fontSize = '';
    sizes.row = [288, 200];
  });

  it('wraps its buttons while nothing has been measured', () => {
    sizes.row = [0, 0];
    const { container } = render(toasts(1));
    sizes.row = [288, 200];
    expect(getComputedStyle(container.querySelector('[data-severity]') as Element).flexWrap).toBe('wrap');
  });

  it('stops watching its boxes when it leaves', () => {
    const disconnect = vi.fn();
    vi.stubGlobal('ResizeObserver', class { observe = noop; unobserve = noop; disconnect = disconnect; });
    const { unmount } = render(toasts(1));
    disconnect.mockClear();
    unmount();
    vi.unstubAllGlobals();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});

describe('the layer over an open keyboard', () => {
  class Viewport extends EventTarget {
    height = window.innerHeight;
    offsetTop = 0;
    scale = 1;
  }
  afterEach(() => vi.unstubAllGlobals());

  /** What the stylesheets say of `element`: jsdom drops a `calc()` with `env()` from the computed style. */
  const ruleOf = (element: HTMLElement): string =>
    [...document.querySelectorAll('style')]
      .flatMap((sheet) => [...(sheet.sheet?.cssRules ?? [])].map((rule) => rule.cssText).concat(sheet.textContent ?? ''))
      .filter((text) => [...element.classList].some((name) => text.includes(name)))
      .join('\n');

  it.each([
    ['top', 0, 'env(safe-area-inset-bottom, 0px) + 0px'],
    ['bottom', 56, 'env(safe-area-inset-bottom, 0px) + 56px'],
  ] as const)('the %s one clears it, or the bar when that is taller', (edge, offset, bar) => {
    const view = new Viewport();
    vi.stubGlobal('visualViewport', view);
    render(<ToastLayer edge={edge} offset={offset} testId="layer" />);
    expect(ruleOf(byId('layer'))).not.toContain('max(');
    view.height -= 300;
    act(() => void view.dispatchEvent(new Event('resize')));
    expect(ruleOf(byId('layer'))).toContain(`max(${bar}, 300px)`);
  });

  it('is never taller than the screen has room for, over the bar', () => {
    render(<ToastLayer edge="bottom" offset={56} testId="layer" />);
    expect(ruleOf(byId('layer'))).toMatch(
      /max-height:\s*calc\(100% - env\(safe-area-inset-top, 0px\) - \(env\(safe-area-inset-bottom, 0px\) \+ 56px\) - 1\.5rem\)/,
    );
  });

  it('takes the height of a bar only at the bottom, where it covers nothing above its toasts', () => {
    render(<ToastLayer offset={64} testId="layer">{null}</ToastLayer>);
    expect(ruleOf(byId('layer'))).not.toContain('64px');
    expect(ruleOf(byId('layer'))).toMatch(/[;{]\s*top:/);
    render(<ToastLayer edge="bottom" offset={64} testId="lane">{null}</ToastLayer>);
    expect(ruleOf(byId('lane'))).toContain('64px');
    expect(ruleOf(byId('lane'))).not.toMatch(/[;{]\s*top:/);
  });
});
