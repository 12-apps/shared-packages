/**
 * The native `InfiniteScroll`: when it asks for the next page, what its tail
 * shows, and how each variant lays out. jsdom lays nothing out, so the scroll
 * view's size, its content's size and each scroll are handed to the handlers
 * it gave the recorded `ScrollView`.
 */
import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { StyleSheet } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { horizontalWidth, InfiniteScroll } from './InfiniteScroll.native';
import { isNearEnd } from './InfiniteScroll.reach.native';
import type { InfiniteScrollProps } from './InfiniteScroll.types.native';
import { UI_LABELS } from '../../../locales';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

type Recorded = Record<string, unknown> & {
  onLayout: (event: { nativeEvent: { layout: { width: number; height: number } } }) => void;
  onContentSizeChange: (width: number, height: number) => void;
  onScroll: (event: unknown) => void;
};
let scrollView: Recorded | undefined;

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    ScrollView: React.forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      scrollView = props as Recorded;
      return React.createElement(actual.ScrollView as React.ElementType, {
        ...props,
        ref,
      });
    }),
  };
});

const theme = createUiTheme();
const factor = theme.density.factor;

const draw = (props: Partial<InfiniteScrollProps> = {}) => {
  const loadMore = props.loadMore ?? vi.fn();
  const all: InfiniteScrollProps = {
    loadingText: 'Loading more',
    endText: 'No more items',
    hasMore: true,
    loading: false,
    children: (
      <React.Fragment>
        {['a', 'b'].map((id) => (
          <span key={id} data-testid={`row-${id}`} />
        ))}
      </React.Fragment>
    ),
    testID: 'list',
    ...props,
    loadMore,
  };
  const view = render(
    <UiProvider theme={theme}>
      <InfiniteScroll {...all} />
    </UiProvider>,
  );
  const rerender = (next: Partial<InfiniteScrollProps>) =>
    view.rerender(
      <UiProvider theme={theme}>
        <InfiniteScroll {...all} {...next} />
      </UiProvider>,
    );
  return { loadMore, rerender };
};

/** The view is 400 tall (or wide), its content `content` long, scrolled to `offset`. */
const sizeAndScroll = (content: number, offset = 0, horizontal = false): void => {
  const view = scrollView!;
  act(() => view.onLayout({ nativeEvent: { layout: { width: 400, height: 400 } } }));
  act(() => view.onContentSizeChange(horizontal ? content : 320, horizontal ? 320 : content));
  if (offset)
    act(() =>
      view.onScroll({
        nativeEvent: {
          contentOffset: horizontal ? { x: offset, y: 0 } : { x: 0, y: offset },
          contentSize: horizontal
            ? { width: content, height: 320 }
            : { width: 320, height: content },
          layoutMeasurement: { width: 400, height: 400 },
        },
      }),
    );
};

const order = (): string[] =>
  Array.from(screen.getByTestId('list').querySelectorAll('[data-testid]')).map((node) =>
    String(node.getAttribute('data-testid')),
  );

afterEach(() => {
  scrollView = undefined;
});

describe('isNearEnd', () => {
  it('answers no until both the view and its content are measured, yes within reach, no beyond it', () => {
    expect(isNearEnd({ offset: 0, viewport: 0, content: 0 }, 150)).toBe(false);
    expect(isNearEnd({ offset: 0, viewport: 400, content: 0 }, 150)).toBe(false);
    expect(isNearEnd({ offset: 0, viewport: 0, content: 200 }, 150)).toBe(false);
    expect(isNearEnd({ offset: 0, viewport: 400, content: 200 }, 150)).toBe(true);
    expect(isNearEnd({ offset: 450, viewport: 400, content: 1000 }, 150)).toBe(true);
    expect(isNearEnd({ offset: 449, viewport: 400, content: 1000 }, 150)).toBe(false);
  });
});

describe('horizontalWidth', () => {
  it('reads the width as the web does', () => {
    expect(horizontalWidth(theme, undefined)).toBe('100%');
    expect(horizontalWidth(theme, 0.5)).toBe('50%');
    expect(horizontalWidth(theme, 1)).toBe('100%');
    expect(horizontalWidth(theme, 240)).toBe(240 * factor);
    expect(horizontalWidth(theme, '240px')).toBe(240);
    expect(horizontalWidth(theme, '40%')).toBe('40%');
    expect(horizontalWidth(theme, 'auto')).toBe('auto');
  });
});

describe('InfiniteScroll (native)', () => {
  it('loads nothing before it is measured, and at once when the content is shorter than the view', () => {
    const { loadMore } = draw();
    expect(loadMore).not.toHaveBeenCalled();
    sizeAndScroll(200);
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('loads once the end is within the threshold, not before', () => {
    const { loadMore } = draw();
    const reach = 150 * factor;
    sizeAndScroll(2000, 2000 - 400 - reach - 1);
    expect(loadMore).not.toHaveBeenCalled();
    sizeAndScroll(2000, 2000 - 400 - reach);
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('honours a custom threshold', () => {
    const { loadMore } = draw({ threshold: 10 });
    sizeAndScroll(2000, 2000 - 400 - 11 * factor);
    expect(loadMore).not.toHaveBeenCalled();
    sizeAndScroll(2000, 2000 - 400);
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('asks once while a page is pending, and never while `loading`', async () => {
    let finish: () => void = () => undefined;
    const loadMore = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    draw({ loadMore });
    sizeAndScroll(200);
    sizeAndScroll(210, 5);
    expect(loadMore).toHaveBeenCalledTimes(1);
    await act(async () => finish());

    const idle = vi.fn();
    draw({ loadMore: idle, loading: true });
    sizeAndScroll(200);
    expect(idle).not.toHaveBeenCalled();
  });

  it('shows the spinner and its text while loading', () => {
    draw({ loading: true, loadingText: 'Carregando mais' });
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.getByText('Carregando mais')).toBeTruthy();
    expect(screen.queryByTestId('infinite-scroll-sentinel')).toBeNull();
  });

  it('shows the end text, or the host end message, and loads no more', () => {
    const { loadMore, rerender } = draw({
      hasMore: false,
      endText: 'Não há mais itens',
    });
    sizeAndScroll(200);
    expect(screen.getByText('Não há mais itens')).toBeTruthy();
    expect(loadMore).not.toHaveBeenCalled();
    rerender({ hasMore: false, endMessage: <span data-testid="custom-end" /> });
    expect(screen.getByTestId('custom-end')).toBeTruthy();
  });

  it('shows the error, falls back to errorText, and loads again once it clears', () => {
    const { loadMore, rerender } = draw({ error: new Error('Falha de rede') });
    sizeAndScroll(200);
    expect(screen.getByText('Falha de rede')).toBeTruthy();
    expect(loadMore).not.toHaveBeenCalled();

    const text = UI_LABELS['pt-BR'].infiniteScroll.loadFailed;
    rerender({ error: new Error(''), errorText: text });
    expect(screen.getByText(text)).toBeTruthy();

    rerender({ error: null });
    act(() => scrollView!.onContentSizeChange(320, 201));
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('hands a thrown load to onError', async () => {
    const onError = vi.fn();
    const failure = new Error('boom');
    draw({ loadMore: vi.fn().mockRejectedValue(failure), onError });
    sizeAndScroll(200);
    await act(async () => undefined);
    expect(onError).toHaveBeenCalledWith(failure);
  });

  it('draws the tail after the rows, and before them for reverse, laid out from the bottom', () => {
    const { rerender } = draw();
    expect(order()).toEqual(['row-a', 'row-b', 'infinite-scroll-sentinel']);
    rerender({ variant: 'reverse' });
    expect(order()).toEqual(['infinite-scroll-sentinel', 'row-a', 'row-b']);
    expect(StyleSheet.flatten(scrollView!.contentContainerStyle as never)).toMatchObject({
      flexDirection: 'column-reverse',
    });
  });

  it('scrolls sideways for horizontal, with one tail, and loads at the right end', () => {
    const { loadMore } = draw({ variant: 'horizontal', width: 0.5 });
    expect(scrollView!.horizontal).toBe(true);
    expect(StyleSheet.flatten(scrollView!.style as never)).toMatchObject({
      width: '50%',
      flexGrow: 0,
    });
    expect(order()).toEqual(['row-a', 'row-b', 'infinite-scroll-sentinel']);
    sizeAndScroll(2000, 2000 - 400, true);
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('watches no scroll in test mode and loads through the trigger', async () => {
    const testTriggerRef: React.MutableRefObject<(() => void) | undefined> = {
      current: undefined,
    };
    const { loadMore } = draw({ testMode: true, testTriggerRef });
    sizeAndScroll(200);
    expect(loadMore).not.toHaveBeenCalled();
    await act(async () => {
      await testTriggerRef.current?.();
    });
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('keeps a long pt-BR loading line inside its row', () => {
    const long =
      'Carregando mais pedidos do histórico da loja, aguarde enquanto buscamos a próxima página';
    draw({ loading: true, loadingText: long });
    const line = screen.getByText(long);
    expect(getComputedStyle(line).flexShrink).toBe('1');
  });
});
