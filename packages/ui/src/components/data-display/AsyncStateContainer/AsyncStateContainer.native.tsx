import * as React from 'react';
import { View } from 'react-native';

import { errorMessageOf, pickNode, type AsyncState } from './AsyncStateContainer.helpers';
import type { AsyncStateContainerProps } from './AsyncStateContainer.types.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { inText } from '../../typography/Text/in-text.native';
import { EmptyState } from '../EmptyState/EmptyState.native';
import { ErrorState } from '../ErrorState/ErrorState.native';
import { LoadingState } from '../LoadingState/LoadingState.native';
import type { InlineLevel } from '../../../platform/inline-level';

/**
 * `data-state`, as something JSX can spread onto a react-native element.
 *
 * Through `dataSet` because react-native-web drops a bare `data-state` prop;
 * the shared stories read the attribute. A device ignores it.
 */
function webDataState(state: AsyncState): object {
  return { dataSet: { state } };
}

type StateBoxProps = Omit<
  AsyncStateContainerProps,
  'emptyTitle' | 'isLoading' | 'error' | 'isEmpty' | `${string}Component` | `render${string}`
> & { state: AsyncState };

/** The one wrapper all four states share. A caller's bare text is drawn in a `Text`, as React Native requires. */
function StateBox({ state, children, ...others }: StateBoxProps): React.JSX.Element {
  return (
    <View
      {...withoutTestIdProps(others)}
      testID={resolveTestId(others) || 'async-state-container'}
      {...webDataState(state)}
    >
      {inText(children)}
    </View>
  );
}

/**
 * The native `AsyncStateContainer`: the web's priority, loading > error >
 * empty > children, over the native `LoadingState`, `ErrorState` and
 * `EmptyState`.
 */
export const AsyncStateContainer: React.FC<AsyncStateContainerProps> = React.memo(function AsyncStateContainer({
  isLoading = false,
  error,
  isEmpty = false,
  children,
  loadingComponent,
  renderLoading,
  errorComponent,
  renderError,
  emptyComponent,
  emptyTitle,
  renderEmpty,
  ...box
}) {
  if (isLoading) {
    return (
      <StateBox {...box} state="loading">
        {pickNode(loadingComponent, renderLoading, <LoadingState />)}
      </StateBox>
    );
  }

  if (error) {
    const message = errorMessageOf(error);
    return (
      <StateBox {...box} state="error">
        {pickNode(errorComponent, renderError && (() => renderError(message)), <ErrorState message={message} />)}
      </StateBox>
    );
  }

  if (isEmpty) {
    return (
      <StateBox {...box} state="empty">
        {pickNode(emptyComponent, renderEmpty, <EmptyState title={emptyTitle} />)}
      </StateBox>
    );
  }

  return (
    <StateBox {...box} state="success">
      {children}
    </StateBox>
  );
});

AsyncStateContainer.displayName = 'AsyncStateContainer';
(AsyncStateContainer as InlineLevel).inlineLevel = false;
