/**
 * The native `InfiniteScroll`: when it asks for the next page, what its tail
 * shows, and how each variant lays out. jsdom lays nothing out, so the scroll
 * view's size, its content's size and each scroll are handed to the handlers
 * it gave the recorded `ScrollView`.
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { StyleSheet } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { horizontalWidth, InfiniteScroll } from './InfiniteScroll.native';
import { isNearEnd } from './InfiniteScroll.reach.native';
import type { InfiniteScrollProps } from './InfiniteScroll.types.native';
import { UI_LABELS } from '../../../locales';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

type Recorded = Record<string, unknown> & {
  onLayout: (event: { nativeEvent: { layout: { width: number; height: number } } }) => void;
  onContentSizeChange: (width: number, height: number) => void;
  onScroll: (event: unknown) => void;
};
/** What the mocked `ScrollView` was last drawn with. */
const recorded: { view?: Recorded } = {};

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    ScrollView: React.forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      recorded.view = props as Recorded;
      return React.createElement(actual.ScrollView as React.ElementType, {
        ...props,
        ref,
      });
    }),
  };
});

const theme = createUiTheme();
const factor = theme.density.factor;

const draw = (props: Partial<InfiniteScrollProps> = {}, look = theme) => {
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
    <UiProvider theme={look}>
      <InfiniteScroll {...all} />
    </UiProvider>,
  );
  const rerender = (next: Partial<InfiniteScrollProps>) =>
    view.rerender(
      <UiProvider theme={look}>
        <InfiniteScroll {...all} {...next} />
      </UiProvider>,
    );
  return { loadMore, rerender };
};

/** The view is 400 tall (or wide), its content `content` long, scrolled to `offset`. */
const sizeAndScroll = (content: number, offset = 0, horizontal = false): void => {
  const view = recorded.view!;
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

/** One scroll report: the view `view` long, its content `content` long, scrolled to `offset`. */
const scrollTo = (offset: number, content: number, view = 400): void =>
  act(() =>
    recorded.view!.onScroll({
      nativeEvent: {
        contentOffset: { x: 0, y: offset },
        contentSize: { width: 320, height: content },
        layoutMeasurement: { width: 320, height: view },
      },
    }),
  );

/** A `loadMore` whose page stays pending until `finish()`. */
const pending = () => {
  const gate = { finish: () => undefined as void };
  const loadMore = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        gate.finish = resolve;
      }),
  );
  return { loadMore, finish: () => gate.finish() };
};

const order = (): string[] =>
  Array.from(screen.getByTestId('list').querySelectorAll('[data-testid]')).map((node) =>
    String(node.getAttribute('data-testid')),
  );

afterEach(() => {
  recorded.view = undefined;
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
    const { loadMore, finish } = pending();
    draw({ loadMore });
    sizeAndScroll(2000, 1600);
    expect(loadMore).toHaveBeenCalledTimes(1);
    // The host never sets `loading`: only the in-flight guard stands between
    // these reports at the end and a second call.
    scrollTo(0, 2000);
    scrollTo(1600, 2000);
    scrollTo(1590, 2000);
    expect(loadMore).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    scrollTo(1600, 2000);
    expect(loadMore).toHaveBeenCalledTimes(2);

    const idle = vi.fn();
    draw({ loadMore: idle, loading: true });
    sizeAndScroll(200);
    expect(idle).not.toHaveBeenCalled();
  });

  it('asks for one page when a page resolves at the end, until the content grows or the scroll moves', async () => {
    const { loadMore, finish } = pending();
    const { rerender } = draw({ loadMore });
    sizeAndScroll(2000, 1600);
    expect(loadMore).toHaveBeenCalledTimes(1);
    rerender({ loading: true });
    // The spinner replaces the sentinel: a taller content, reported while loading.
    act(() => recorded.view!.onContentSizeChange(320, 2040));
    await act(async () => finish());
    // The page is in, `loading` is off, and the view has not measured it yet.
    rerender({ loading: false });
    await act(async () => undefined);
    expect(loadMore).toHaveBeenCalledTimes(1);
    // The new rows are measured: the end is far again, nothing to ask.
    act(() => recorded.view!.onContentSizeChange(320, 4000));
    expect(loadMore).toHaveBeenCalledTimes(1);
    // The user scrolls to the new end: the next page.
    scrollTo(3600, 4000);
    expect(loadMore).toHaveBeenCalledTimes(2);
  });

  it('asks again when a resolved page leaves the content still short', async () => {
    const { loadMore, finish } = pending();
    const { rerender } = draw({ loadMore });
    sizeAndScroll(200);
    expect(loadMore).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    rerender({ loading: false });
    expect(loadMore).toHaveBeenCalledTimes(1);
    act(() => recorded.view!.onContentSizeChange(320, 300));
    expect(loadMore).toHaveBeenCalledTimes(2);
  });

  it('asks again in reverse when a page lands above and the content is still short', async () => {
    const { loadMore, finish } = pending();
    const { rerender } = draw({ loadMore, variant: 'reverse' });
    sizeAndScroll(200);
    expect(loadMore).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    rerender({ loading: false });
    // No scroll can reach a list that does not fill the view: its size report asks.
    act(() => recorded.view!.onContentSizeChange(320, 300));
    expect(loadMore).toHaveBeenCalledTimes(2);
  });

  it('asks again in reverse once an error clears while the view stands at the end', async () => {
    const { loadMore, finish } = pending();
    const { rerender } = draw({ loadMore, variant: 'reverse' });
    sizeAndScroll(2000, 1600);
    expect(loadMore).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    // The page failed: no page landed, so the reach is not spent.
    rerender({ loading: false, error: new Error('Falha de rede') });
    act(() => recorded.view!.onContentSizeChange(320, 2040));
    expect(loadMore).toHaveBeenCalledTimes(1);
    // The host clears it ("Tentar de novo"): the view still stands at the end,
    // and asks with no report of its own, once.
    rerender({ loading: false, error: null });
    expect(loadMore).toHaveBeenCalledTimes(2);
    act(() => recorded.view!.onContentSizeChange(320, 2000));
    expect(loadMore).toHaveBeenCalledTimes(2);
  });

  it('keeps asking in reverse while the content cannot leave the reach', async () => {
    const { loadMore, finish } = pending();
    const { rerender } = draw({ loadMore, variant: 'reverse' });
    // Longer than the view, shorter than the view and the threshold: no
    // scroll can take the end out of reach.
    sizeAndScroll(450, 50);
    expect(loadMore).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    rerender({ loading: false });
    act(() => recorded.view!.onContentSizeChange(320, 500));
    expect(loadMore).toHaveBeenCalledTimes(2);
  });

  it('asks for one page when a reverse page lands above a view held at the end', async () => {
    const { loadMore, finish } = pending();
    const { rerender } = draw({ loadMore, variant: 'reverse' });
    sizeAndScroll(2000, 1600);
    expect(loadMore).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    rerender({ loading: false });
    // The page lands above the view and the browser keeps the view where it
    // was: 1000 taller, scrolled 951 further, the end 49 away, within reach.
    act(() => recorded.view!.onContentSizeChange(320, 3000));
    scrollTo(2551, 3000);
    expect(loadMore).toHaveBeenCalledTimes(1);
    // Only a scroll that leaves the reach and comes back asks for the next.
    scrollTo(2000, 3000);
    expect(loadMore).toHaveBeenCalledTimes(1);
    scrollTo(2600, 3000);
    expect(loadMore).toHaveBeenCalledTimes(2);
  });

  it('asks for the next page when a jump reaches the new end before its size is reported', async () => {
    const { loadMore, finish } = pending();
    const { rerender } = draw({ loadMore });
    sizeAndScroll(2000, 1600);
    expect(loadMore).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    rerender({ loading: false });
    // Straight to the end of the longer content, its first report a scroll.
    scrollTo(3600, 4000);
    expect(loadMore).toHaveBeenCalledTimes(2);
  });

  it('shows the spinner and its text while loading', async () => {
    const { rerender } = draw({ loadingText: 'Carregando mais' });
    expect(screen.getByTestId('infinite-scroll-sentinel')).toBeTruthy();
    rerender({ loading: true });
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.getByText('Carregando mais')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('infinite-scroll-sentinel')).toBeNull());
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
    act(() => recorded.view!.onContentSizeChange(320, 201));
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
    expect(StyleSheet.flatten(recorded.view!.contentContainerStyle as never)).toMatchObject({
      flexDirection: 'column-reverse',
    });
  });

  it('scrolls sideways for horizontal, with one tail, and loads at the right end', () => {
    const { loadMore } = draw({ variant: 'horizontal', width: 0.5 });
    expect(recorded.view!.horizontal).toBe(true);
    expect(StyleSheet.flatten(recorded.view!.style as never)).toMatchObject({
      width: '50%',
      flexGrow: 0,
    });
    expect(order()).toEqual(['row-a', 'row-b', 'infinite-scroll-sentinel']);
    // A wide, short strip: 300 wide by 120 tall, its content 2000 wide by 120
    // tall. Read along the wrong axis, either measure would answer at once.
    const reach = 150 * factor;
    const sideways = (x: number) =>
      act(() =>
        recorded.view!.onScroll({
          nativeEvent: {
            contentOffset: { x, y: 0 },
            contentSize: { width: 2000, height: 120 },
            layoutMeasurement: { width: 300, height: 120 },
          },
        }),
      );
    act(() => recorded.view!.onLayout({ nativeEvent: { layout: { width: 300, height: 120 } } }));
    act(() => recorded.view!.onContentSizeChange(2000, 120));
    expect(loadMore).not.toHaveBeenCalled();
    sideways(2000 - 300 - reach - 1);
    expect(loadMore).not.toHaveBeenCalled();
    sideways(2000 - 300 - reach);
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

describe('InfiniteScroll (native) at a density other than 1', () => {
  const dense = createUiTheme({ density: 1.25 });
  const scale = dense.density.factor;

  it('runs on a theme whose factor is not 1', () => {
    expect(scale).toBe(1.25);
  });

  it('scales the threshold with the density', () => {
    const { loadMore } = draw({}, dense);
    const reach = 150 * scale;
    sizeAndScroll(2000, 2000 - 400 - reach - 1);
    expect(loadMore).not.toHaveBeenCalled();
    sizeAndScroll(2000, 2000 - 400 - reach);
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('scales a custom threshold with the density', () => {
    const { loadMore } = draw({ threshold: 10 }, dense);
    sizeAndScroll(2000, 2000 - 400 - 10 * scale - 1);
    expect(loadMore).not.toHaveBeenCalled();
    sizeAndScroll(2000, 2000 - 400 - 10 * scale);
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('scales a design-px horizontal width, and leaves px strings and fractions alone', () => {
    expect(horizontalWidth(dense, 240)).toBe(300);
    expect(horizontalWidth(dense, '240px')).toBe(240);
    expect(horizontalWidth(dense, 0.5)).toBe('50%');
  });
});

it('keeps its own end text in a box that says what its words look like, and lets the items take it', () => {
  const drawn = (said: boolean): { end: string | undefined; item: string } => {
    cleanup();
    render(
      <UiProvider>
        <Box text={said ? { align: 'end', color: 'danger', ink: 'onTint', noWrap: true } : undefined}>
          <InfiniteScroll loadMore={vi.fn()} hasMore={false} loading={false} loadingText="Buscando" endText="Fim">
            <Text testID="item">Ana</Text>
          </InfiniteScroll>
        </Box>
      </UiProvider>,
    );
    return { end: screen.getByText('Fim').outerHTML, item: screen.getByTestId('item').outerHTML };
  };
  const [plain, said] = [drawn(false), drawn(true)];
  expect(said.end).toBe(plain.end);
  expect(said.item).not.toBe(plain.item);
});
