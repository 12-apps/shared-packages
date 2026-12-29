import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastCard } from './ToastCard';
import { ToastLane, ToastLayer, ToastSlot } from './ToastLayer';

const noop = (): void => undefined;
const card = (actions: string[], dismissible = true): React.JSX.Element => (
  <ToastCard message="Sem internet" severity="error" actions={actions.map((label) => ({ label }))} dismissible={dismissible} dismissLabel="Fechar" onAction={noop} onClose={noop} />
);
const words = (): HTMLElement => screen.getByTestId('toast-message').parentElement as HTMLElement;

/** What the sheets say of `element`, as written: jsdom computes no `max()` and no `env()`. */
const rulesOf = (element: HTMLElement): string =>
  [...document.querySelectorAll('style')]
    .flatMap((sheet) => [...(sheet.sheet?.cssRules ?? [])].map((rule) => rule.cssText).concat(sheet.textContent ?? ''))
    .filter((text) => [...element.classList].some((name) => text.includes(name)))
    .join('\n');

describe('the room of a sentence on a short screen', () => {
  // The card's own 52 (its gaps and paddings), and 48 for each button.
  it.each([
    [[], false, '3.25rem'],
    [[], true, '6.25rem'],
    [['Desfazer', 'Abrir'], true, '12.25rem'],
  ] as const)('with %j and a close: %s, leaves %s to the rest of the card, never under two lines', (actions, dismissible, rest) => {
    render(card([...actions], dismissible));
    const room = (height: string) =>
      `max(2.5rem, calc(${height} - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - var(--toast-offset, 0px) - ${rest}))`;
    expect(rulesOf(words())).toContain(room('100vh'));
    expect(rulesOf(words())).toContain(room('100dvh'));
  });

  it('scrolls past its room, outlined while the keyboard is on it', () => {
    render(card([]));
    expect(getComputedStyle(words()).overflowY).toBe('auto');
    expect(rulesOf(words())).toMatch(/:focus-visible\s*\{\s*outline:[^;]*rem solid/);
  });

  it('keeps room beside its text for a letter that leans out, and the text where it was', () => {
    render(card([]));
    const { paddingLeft, paddingRight, marginLeft, marginRight } = getComputedStyle(words());
    expect({ paddingLeft, paddingRight, marginLeft, marginRight }).toEqual({ paddingLeft: '4px', paddingRight: '4px', marginLeft: '-4px', marginRight: '-4px' });
  });

  it('has nothing beside its sentence with no button', () => {
    render(card([], false));
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(words().parentElement?.parentElement?.childElementCount).toBe(1);
  });

  it('counts the bar under a bottom layer out, and nothing at the top', () => {
    render(<ToastLayer edge="bottom" offset={64} testId="lane">{null}</ToastLayer>);
    render(<ToastLayer offset={64} testId="top">{null}</ToastLayer>);
    expect(rulesOf(screen.getByTestId('lane'))).toMatch(/--toast-offset:\s*64px/);
    expect(rulesOf(screen.getByTestId('top'))).not.toContain('--toast-offset');
  });
});

// jsdom lays nothing out: `ALoneCardStaysOnTheScreenUnderANotice` measures it, this holds when each rule applies.
describe('a card alone in a column its host lowered', () => {
  const styleOf = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));
  const column = (inLane: string[], inSlot: string[]): void => {
    const cards = (ids: string[]) => ids.map((id) => <p key={id} data-testid={id} />);
    render(<ToastLayer testId="column"><ToastLane>{cards(inLane)}</ToastLane><ToastSlot onReady={noop} testId="slot" /></ToastLayer>);
    screen.getByTestId('slot').append(...inSlot.map((id) => Object.assign(document.createElement('p'), { id })));
  };
  const lane = (): string => {
    const { flexShrink, minHeight, justifyContent } = getComputedStyle(screen.getByTestId('column').firstElementChild as HTMLElement);
    return [flexShrink, minHeight, justifyContent].join(' ').trim();
  };

  it('keeps its bottom on the screen from the lane, only while it is alone', () => {
    column(['a'], []);
    expect(lane()).toBe('1 0 flex-end');
  });

  it.each([[['a', 'b'], []], [['a'], ['b']], [[], ['a', 'b']]])('leaves a pile of %j and %j as it is', (inLane, inSlot) => {
    column(inLane, inSlot);
    expect(lane()).toBe('0');
    expect(styleOf('slot').justifyContent).toBe('');
  });

  it('keeps its bottom on the screen from the slot, at the top of it when it fits', () => {
    column([], ['a']);
    expect(styleOf('slot').justifyContent).toBe('flex-end');
    expect(getComputedStyle(screen.getByTestId('slot').firstElementChild as HTMLElement).marginBottom).toBe('auto');
  });
});

describe('a sentence as a stop of the keyboard', () => {
  const observed: Element[] = [];
  const disconnect = vi.fn();
  const box = { resized: noop, textHeight: 0 };
  beforeEach(() => {
    observed.length = 0;
    disconnect.mockClear();
    vi.stubGlobal('ResizeObserver', class {
      constructor(changed: () => void) { box.resized = changed; }
      observe(part: Element) { observed.push(part); }
      disconnect = disconnect;
    });
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => box.textHeight);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const at = (height: number): void => {
    box.textHeight = height;
    act(() => box.resized());
  };

  it('is a named group only while it scrolls', () => {
    render(card([]));
    at(100);
    expect(screen.queryAllByRole('group')).toHaveLength(0);
    expect(words()).not.toHaveAttribute('tabindex');
    at(101);
    expect(screen.getByRole('group', { name: 'Sem internet' })).toBe(words());
    expect(words()).toHaveAttribute('tabindex', '0');
    at(100);
    expect(words()).not.toHaveAttribute('tabindex');
  });

  it('watches its box and its text, and lets go of them when it leaves', () => {
    const { unmount } = render(card([]));
    expect(observed).toEqual([words(), screen.getByTestId('toast-message')]);
    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
