import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text as RNText, View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { AsyncStateContainer } from './AsyncStateContainer.native';
import type { AsyncStateContainerProps } from './AsyncStateContainer.types.native';
import { ErrorState } from '../ErrorState/ErrorState.native';

/** Rendered through react-native-web, so `testID` is `data-testid` and `dataSet.state` is `data-state`. */
const content = <RNText testID="content">Pedidos</RNText>;

const show = (props: Partial<AsyncStateContainerProps> = {}) =>
  render(
    <AsyncStateContainer emptyTitle="Nenhum pedido" {...props}>
      {props.children ?? content}
    </AsyncStateContainer>,
  );

const box = () => screen.getByTestId('async-state-container');

describe('AsyncStateContainer (native)', () => {
  it('shows the children when nothing else applies', () => {
    show({ error: null });
    expect(box()).toHaveAttribute('data-state', 'success');
    expect(screen.getByTestId('content')).toHaveTextContent('Pedidos');
  });

  it.each([
    ['loading', { isLoading: true }, 'loading-state'],
    ['error', { error: 'Falhou' }, 'error-state'],
    ['empty', { isEmpty: true }, 'empty-state'],
  ] as const)('draws the default %s state in place of the children', (state, props, id) => {
    show(props);
    expect(box()).toHaveAttribute('data-state', state);
    expect(box()).toContainElement(screen.getByTestId(id));
    expect(screen.queryByTestId('content')).toBeNull();
  });

  it('puts loading before error before empty', () => {
    const all = { isLoading: true, error: 'Falhou', isEmpty: true };
    const { unmount } = show(all);
    expect(box()).toHaveAttribute('data-state', 'loading');
    expect(screen.queryByTestId('error-state')).toBeNull();
    unmount();
    show({ ...all, isLoading: false });
    expect(box()).toHaveAttribute('data-state', 'error');
    expect(screen.queryByTestId('empty-state')).toBeNull();
  });

  it('says the empty title, and the message of a string or an Error', () => {
    const { unmount } = show({ isEmpty: true });
    expect(screen.getByTestId('empty-state-title')).toHaveTextContent('Nenhum pedido');
    unmount();
    const second = show({ error: 'Sem conexão' });
    expect(screen.getByTestId('error-state-message')).toHaveTextContent('Sem conexão');
    second.unmount();
    show({ error: new Error('Tempo esgotado') });
    expect(screen.getByTestId('error-state-message')).toHaveTextContent('Tempo esgotado');
  });

  it.each([
    ['loading', { isLoading: true }, 'loadingComponent', 'renderLoading'],
    ['error', { error: new Error('Falhou') }, 'errorComponent', 'renderError'],
    ['empty', { isEmpty: true }, 'emptyComponent', 'renderEmpty'],
  ] as const)('takes the %s component over the render function, and that over the default', (state, props, node, draw) => {
    const renderFn = vi.fn((_message?: string) => <View testID="drawn" />);
    const { unmount } = show({ ...props, [draw]: renderFn });
    expect(screen.getByTestId('drawn')).toBeInTheDocument();
    expect(screen.queryByTestId(`${state}-state`)).toBeNull();
    if (state === 'error') expect(renderFn).toHaveBeenCalledWith('Falhou');
    unmount();
    renderFn.mockClear();
    show({ ...props, [draw]: renderFn, [node]: <View testID="given" /> });
    expect(screen.getByTestId('given')).toBeInTheDocument();
    expect(renderFn).not.toHaveBeenCalled();
  });

  it.each([
    ['children', { children: 'Só texto' }],
    ['loadingComponent', { isLoading: true, loadingComponent: 'Só texto' }],
    ['renderError', { error: 'x', renderError: () => 'Só texto' }],
    ['emptyComponent', { isEmpty: true, emptyComponent: 'Só texto' }],
  ] as const)('draws bare text from %s inside a Text, as React Native requires', (_slot, props) => {
    show(props);
    expect(screen.getByText('Só texto').className).toMatch(/css-text-/);
  });

  it('runs the retry of a given ErrorState', () => {
    const onRetry = vi.fn();
    show({ error: 'x', errorComponent: <ErrorState message="Falhou" onRetry={onRetry} /> });
    fireEvent.click(screen.getByTestId('error-state-retry-button'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('takes either spelling of the test id, a style and a View prop', () => {
    const { unmount } = show({ dataTestId: 'pedidos', style: { padding: 12 }, 'aria-label': 'Lista' });
    expect(screen.getByTestId('pedidos')).toHaveStyle({ padding: '12px' });
    expect(screen.getByLabelText('Lista')).toBe(screen.getByTestId('pedidos'));
    unmount();
    show({ testID: 'outro' });
    expect(screen.getByTestId('outro')).toHaveAttribute('data-state', 'success');
  });
});
