/**
 * A browser's timer holds at most 2^31 - 1 ms and fires at once for anything
 * longer, `Infinity` included. A toast asked to stay that long has no time
 * limit, and then it has a way out too: it may cover the page only because it
 * can be sent away.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SonnerProvider, useSonner } from '../Sonner';
import { ToastContainer, ToastProvider, useToast } from '../Toast';

type Limits = { duration?: number; persistent?: boolean; closable?: boolean };

const page: { raise?: (limits: Limits) => void } = {};

function ToastPage(): null {
  const { addToast } = useToast();
  page.raise = (limits) => addToast({ message: 'Sem conexão', closeLabel: 'Fechar aviso', ...limits });
  return null;
}

function SonnerPage(): null {
  const { toast } = useSonner();
  page.raise = (limits) => toast('Sem conexão', limits);
  return null;
}

const mountToast = () =>
  render(
    <ToastProvider>
      <ToastPage />
      <ToastContainer />
    </ToastProvider>,
  );

const mountSonner = () =>
  render(
    <SonnerProvider dismissLabel="Fechar aviso">
      <SonnerPage />
    </SonnerProvider>,
  );

const raise = (limits: Limits) => act(() => page.raise?.(limits));
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const isUp = () => screen.queryAllByText('Sem conexão').length > 0;
const closeButton = () => screen.queryByRole('button', { name: 'Fechar aviso' });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe.each([
  ['Toast', mountToast],
  ['Sonner', mountSonner],
])('%s', (_name, mount) => {
  it.each([Infinity, 2 ** 31])('keeps a toast raised for %s ms, and lets the person close it', (duration) => {
    mount();
    raise({ duration, closable: false });
    advance(60_000);
    expect(isUp()).toBe(true);
    fireEvent.click(closeButton() as HTMLElement);
    advance(1000);
    expect(isUp()).toBe(false);
  });

  it('still times the longest duration a timer holds', () => {
    mount();
    raise({ duration: 2 ** 31 - 1, closable: false });
    advance(2 ** 31 - 2);
    expect(isUp()).toBe(true);
    expect(closeButton()).toBeNull();
    advance(1000);
    expect(isUp()).toBe(false);
  });

  it.each([NaN, -1])('still lets a toast raised for %s ms go at once', (duration) => {
    mount();
    raise({ duration });
    advance(1000);
    expect(isUp()).toBe(false);
  });

  it('still draws a pinned toast with no close button when it asks for none', () => {
    mount();
    raise({ persistent: true, closable: false });
    advance(60_000);
    expect(isUp()).toBe(true);
    expect(closeButton()).toBeNull();
  });
});
