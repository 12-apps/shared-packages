/**
 * A PHONE, ITS SOFT KEYBOARD AND THE LAYOUT JSDOM DOES NOT DO, FOR AN OVERLAY
 * WITH FIELDS IN IT.
 *
 * The window is 390x844 and the keyboard's top edge comes up at 504, as on the
 * phone FUT-8660 was read on. jsdom lays nothing out, so a test says where a
 * view stands (`stand`) and tells react-native-web of its size (`layOut`); a
 * scroller scrolls when told to. What is asked afterwards is what a person
 * sees: whether the focused field is in the visible body, above the keyboard.
 */
/* eslint-disable test-flakiness/no-global-state-mutation --
 * The window, the keyboard and the sizes jsdom lacks ARE global state: `phone`
 * sets them again for each test, and its `undo` gives them back. */
import { act, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Dimensions, Keyboard, TextInput, type EmitterSubscription, type KeyboardEvent } from 'react-native';
import { expect, vi } from 'vitest';

import { Input } from '../components/form/Input/index.native';

export const PHONE = { width: 390, height: 844 };
export const KEYBOARD_TOP = 504;

/** The label of the `n`th field of `NineFields`, from one. */
export const fieldLabel = (n: number): string => `Campo ${n}`;

/** Nine fields, one under the other: the ninth is the one a person types in at the foot. */
export function NineFields(): React.JSX.Element {
  return (
    <>
      {Array.from({ length: 9 }, (_, index) => (
        <Input key={index} label={fieldLabel(index + 1)} />
      ))}
    </>
  );
}

type Listener = (event: KeyboardEvent) => void;

// react-native-web keeps the first `ResizeObserver` it makes for the whole file, so what it is told lives out here.
let tell: ResizeObserverCallback = () => undefined;

class Observer {
  constructor(callback: ResizeObserverCallback) {
    tell = callback;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/** Runs react-native-web's zero timers: a layout and a measure answer in one. */
async function timers(): Promise<void> {
  await act(async () => {
    // eslint-disable-next-line test-flakiness/no-unconditional-wait -- not a guess at a duration: react-native-web measures in a zero timer, and timers of one delay run in order.
    await new Promise((read) => setTimeout(read, 0));
  });
}

export interface Phone {
  /** The keyboard comes up, its top edge at `screenY`. */
  showKeyboard: (screenY?: number) => void;
  /** The keyboard goes down while someone listens. */
  hideKeyboard: () => void;
  /** `node` is laid out at this size, and react-native-web is told. */
  layOut: (node: Element, size: { width?: number; height: number }) => Promise<void>;
  /** The keyboard is already up, top edge at `screenY`, before anyone listens: what `Keyboard.metrics()` answers. */
  keyboardAlreadyUp: (screenY?: number) => void;
  /** The keyboard went down while no one listened: `Keyboard.metrics()` answers none. */
  keyboardAlreadyDown: () => void;
  /** How many keyboard listeners are subscribed now, each subscription counted until its own `remove`. */
  listening: () => number;
  undo: () => void;
}

/** A 390x844 window whose keyboard a test raises. */
export function phone(): Phone {
  const listeners = new Map<string, Set<Listener>>();
  const dimensions = vi.spyOn(Dimensions, 'get').mockReturnValue({ ...PHONE, scale: 1, fontScale: 1 });
  const added = vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
    const set = listeners.get(name) ?? new Set<Listener>();
    set.add(listener as Listener);
    listeners.set(name, set);
    return { remove: () => set.delete(listener as Listener) } as unknown as EmitterSubscription;
  });
  vi.stubGlobal('ResizeObserver', Observer);
  const metrics = Object.getOwnPropertyDescriptor(Keyboard, 'metrics');
  return {
    keyboardAlreadyUp: (screenY = KEYBOARD_TOP) => {
      const endCoordinates = { screenX: 0, screenY, width: PHONE.width, height: PHONE.height - screenY };
      Object.defineProperty(Keyboard, 'metrics', { configurable: true, writable: true, value: () => endCoordinates });
    },
    keyboardAlreadyDown: () => {
      Object.defineProperty(Keyboard, 'metrics', { configurable: true, writable: true, value: () => undefined });
    },
    listening: () => [...listeners.values()].reduce((count, set) => count + set.size, 0),
    showKeyboard: (screenY = KEYBOARD_TOP) => {
      const endCoordinates = { screenX: 0, screenY, width: PHONE.width, height: PHONE.height - screenY };
      act(() => listeners.get('keyboardDidShow')?.forEach((listener) => listener({ endCoordinates } as KeyboardEvent)));
    },
    hideKeyboard: () => {
      act(() => listeners.get('keyboardDidHide')?.forEach((listener) => listener({} as KeyboardEvent)));
    },
    layOut: async (node, { width = PHONE.width, height }) => {
      Object.defineProperty(node, 'offsetWidth', { configurable: true, value: width });
      Object.defineProperty(node, 'offsetHeight', { configurable: true, value: height });
      act(() => tell([{ target: node } as unknown as ResizeObserverEntry], {} as ResizeObserver));
      await timers();
    },
    undo: () => {
      dimensions.mockRestore();
      added.mockRestore();
      if (metrics) Object.defineProperty(Keyboard, 'metrics', metrics);
      else delete (Keyboard as { metrics?: unknown }).metrics;
      vi.unstubAllGlobals();
    },
  };
}

export interface Body {
  node: Element;
  top: number;
  height: number;
  offset: number;
}

const place = (node: Element, top: () => number, height: () => number): void => {
  Object.assign(node, { getBoundingClientRect: () => new DOMRect(0, top(), 320, height()) });
};

/** The scroller around `node`: react-native-web's vertical `ScrollView` is the element that scrolls. */
export function scrollerOf(node: Element): Element {
  let at: Element | null = node.parentElement;
  while (at && getComputedStyle(at).overflowY !== 'auto' && getComputedStyle(at).overflowY !== 'scroll') at = at.parentElement;
  if (!at) throw new Error('no scroller around the field');
  return at;
}

/** Stands the scroller at `top`, `height` tall, over content `length` tall. It scrolls when told to. */
export function standBody(node: Element, { top, height, length }: { top: number; height: number; length: number }): Body {
  const body: Body = { node, top, height, offset: 0 };
  place(node, () => body.top, () => body.height);
  place(node.firstElementChild as Element, () => body.top - body.offset, () => length);
  Object.assign(node, {
    scrollTo: ({ y }: { y: number }) => {
      body.offset = y;
    },
  });
  return body;
}

/** Stands the `n`th field 40 tall, `y` down the content of `body`, and gives it the focus. */
export async function focusField(n: number, body: Body, y: number): Promise<HTMLElement> {
  const field = screen.getByRole('textbox', { name: fieldLabel(n) });
  place(field, () => body.top - body.offset + y, () => 40);
  // An overlay takes the focus to itself as it opens; only then does the field keep it.
  await waitFor(() => {
    act(() => TextInput.State.focusTextInput(field as never));
    expect(document.activeElement).toBe(field);
  });
  return field;
}

/** The body is laid out at its new room, and the frame a scroll waits for is run. */
export async function roomBecomes(device: Phone, body: Body, height: number): Promise<void> {
  const frames: FrameRequestCallback[] = [];
  const held = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((run) => frames.push(run));
  try {
    body.height = height;
    await device.layOut(body.node, { height });
    await act(async () => frames.forEach((run) => run(0)));
    await timers();
  } finally {
    held.mockRestore();
  }
}

/** A person sees the field: inside the visible body, and above the keyboard. */
export function inSight(field: HTMLElement, body: Body, keyboardTop = KEYBOARD_TOP): boolean {
  const { top, bottom } = field.getBoundingClientRect();
  return top >= body.top && bottom <= Math.min(body.top + body.height, keyboardTop);
}

/** A length a style sets in px on `node`; `fallback` where it sets none. */
export function styleLength(node: Element, key: 'paddingBottom' | 'maxHeight', fallback: number): number {
  const value = Number.parseFloat(getComputedStyle(node)[key]);
  return Number.isNaN(value) ? fallback : value;
}

/** Where a panel moved by a transform stands: its `translateY`, in px. */
export function translatedTop(node: Element): number {
  const found = /translateY\((-?[\d.]+)px\)/.exec((node as HTMLElement).style.transform);
  return found ? Number(found[1]) : 0;
}

/** Where a panel `height` tall ends: a panel flipped above its anchor is moved up by its own height too. */
export function translatedBottom(node: Element, height: number): number {
  const flipped = (node as HTMLElement).style.transform.includes('translateY(-100%)');
  return translatedTop(node) + (flipped ? 0 : height);
}
