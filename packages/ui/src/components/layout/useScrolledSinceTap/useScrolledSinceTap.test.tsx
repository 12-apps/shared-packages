import { fireEvent, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const scrollTo = (y: number): void => {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
};

/** The record is the document's, so each test takes a module that has heard nothing yet. */
async function fresh(): Promise<() => boolean> {
  vi.resetModules();
  const { useScrolledSinceTap } = await import('./useScrolledSinceTap');
  return renderHook(() => useScrolledSinceTap()).result.current;
}

function drawer(): { box: HTMLElement; button: HTMLElement } {
  const box = document.createElement('div');
  box.style.overflowY = 'auto';
  const button = document.createElement('button');
  box.append(button);
  document.body.append(box);
  return { box, button };
}

afterEach(() => {
  scrollTo(0);
  document.body.replaceChildren();
});

describe('useScrolledSinceTap (web)', () => {
  it('is false before any tap, wherever the page stands', async () => {
    const scrolled = await fresh();
    scrollTo(400);
    expect(scrolled()).toBe(false);
  });

  it.each([
    ['pointerdown', () => fireEvent.pointerDown(document.body)],
    ['click', () => fireEvent.click(document.body)],
    ['keydown', () => fireEvent.keyDown(document.body, { key: 'Enter' })],
  ])('counts from the last %s', async (_type, tap) => {
    const scrolled = await fresh();
    scrollTo(100);
    tap();
    expect(scrolled()).toBe(false);
    scrollTo(101);
    expect(scrolled()).toBe(false);
    scrollTo(160);
    expect(scrolled()).toBe(true);
    tap();
    expect(scrolled()).toBe(false);
  });

  it('sees a scroller around what was tapped move, where the window stands still', async () => {
    const scrolled = await fresh();
    const { box, button } = drawer();
    fireEvent.click(button);
    expect(scrolled()).toBe(false);
    box.scrollTop = 80;
    expect(scrolled()).toBe(true);
  });

  it('hears a tap on a control that stops the event', async () => {
    const scrolled = await fresh();
    const { button } = drawer();
    button.addEventListener('click', (event) => event.stopPropagation());
    fireEvent.click(button);
    scrollTo(50);
    expect(scrolled()).toBe(true);
  });

  it('hears a tap made before anything calls the hook', async () => {
    vi.resetModules();
    const { useScrolledSinceTap } = await import('./useScrolledSinceTap');
    fireEvent.click(document.body);
    scrollTo(300);
    expect(renderHook(() => useScrolledSinceTap()).result.current()).toBe(true);
  });

  it('loads with no document', async () => {
    vi.resetModules();
    vi.stubGlobal('document', undefined);
    await expect(import('./useScrolledSinceTap')).resolves.toBeDefined();
    vi.unstubAllGlobals();
  });
});
