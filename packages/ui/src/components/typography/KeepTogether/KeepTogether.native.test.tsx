import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { KeepTogether } from './index.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../Text/Text.native';

const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/** jsdom lays nothing out, so the width react-native-web reads is supplied. */
function layOut(testID: string, width: number): void {
  const element = screen.getByTestId(testID);
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 40 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
afterAll(() => vi.unstubAllGlobals());

const words = (): string => screen.getByTestId('line').textContent ?? '';

describe('KeepTogether (native)', () => {
  it('joins its words, and leaves the text round them free to wrap', () => {
    render(
      <Text testID="line">
        by Ana <KeepTogether>Souza - DRIVER, req-1</KeepTogether>
      </Text>,
    );
    expect(words()).toBe('by Ana Souza\u00A0-\u00A0DRIVER,\u00A0req-\u20601');
  });

  it('is the same words as the web, but for the space and the mark with no width', () => {
    const text = 'Ana Souza-Lima · DRIVER, req-1 -- 2026-12-12';
    render(
      <Text testID="line">
        <KeepTogether>{text}</KeepTogether>
      </Text>,
    );
    expect(words()).not.toBe(text);
    expect(words().replaceAll('\u00A0', ' ').replaceAll('\u2060', '')).toBe(text);
  });

  it('lets go by a prop, a piece held inside it still whole', () => {
    const line = (held: boolean): React.JSX.Element => (
      <Text testID="line">
        <KeepTogether held={held}>
          {'Ana Lui'}
          <KeepTogether>za · DRIVER</KeepTogether>
        </KeepTogether>
      </Text>
    );
    const { rerender } = render(line(true));
    expect(words()).toBe('Ana\u00A0Luiza\u00A0·\u00A0DRIVER');
    rerender(line(false));
    expect(words()).toBe('Ana Luiza\u00A0·\u00A0DRIVER');
  });

  it('holds from the width of the container it names, and lets go under it', async () => {
    render(
      <Box testID="list" container="list">
        <Box container="card">
          <Text testID="line">
            <KeepTogether from="px(640)" container="list">
              Souza · DRIVER
            </KeepTogether>
          </Text>
        </Box>
      </Box>,
    );
    expect(words()).toBe('Souza · DRIVER');
    layOut('list', 640);
    await waitFor(() => expect(words()).toBe('Souza\u00A0·\u00A0DRIVER'));
    layOut('list', 639);
    await waitFor(() => expect(words()).toBe('Souza · DRIVER'));
  });

  it('with no container round it, holds nothing from a width', () => {
    render(
      <Text testID="line">
        <KeepTogether from={0}>Souza · DRIVER</KeepTogether>
      </Text>,
    );
    expect(words()).toBe('Souza · DRIVER');
  });
});
