/**
 * The native resolver's test bench: a queue, the host's words, a step whose
 * title spreads `titleProps` on a react-native `Text`, and a render that can
 * be re-rendered with new props. Shared by the `*.native.test.tsx` files.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Text, View } from 'react-native';
import { vi } from 'vitest';

import { SequenceResolver } from '../SequenceResolver.native';
import type {
  SequenceItem,
  SequenceResolverLabels,
  SequenceResolverProps,
  SequenceStep,
  SequenceStepApi,
} from '../SequenceResolver.types.native';

export interface Problem extends SequenceItem {
  name: string;
}

export const P = (key: string, kindLabel = 'Compra'): Problem => ({ key, kindLabel, name: `Item ${key}` });

export const LABELS: SequenceResolverLabels = {
  back: 'Voltar',
  backAccessible: 'Voltar ao problema anterior',
  close: 'Fechar',
  skip: 'Depois',
  step: (position, total, item) => `Problema ${position} de ${total} · ${item.kindLabel}`,
  introStep: 'Problemas',
  doneStep: 'Pronto',
  progress: 'Progresso',
  failed: 'Não deu certo',
};

/** The documented shape: the item's name as the title, a "Salvar" primary. */
export function saveStep(item: Problem, api: SequenceStepApi<string>, extra: Partial<SequenceStep> = {}): SequenceStep {
  return {
    content: (
      <View>
        <Text {...api.titleProps} testID={`title-${item.key}`}>
          {item.name}
        </Text>
        <Text>O que aconteceu?</Text>
      </View>
    ),
    primary: { label: 'Salvar', onClick: () => api.resolve(`salvo ${item.key}`) },
    ...extra,
  };
}

export type Props = SequenceResolverProps<Problem, string>;

/** `wrapper`: what the resolver renders inside, a theme provider say. */
export function renderResolver(overrides: Partial<Props> = {}, wrapper?: React.JSXElementConstructor<{ children: React.ReactNode }>) {
  const props: Props = {
    open: true,
    onClose: vi.fn(),
    queue: [P('a'), P('b'), P('c')],
    renderStep: (item, api) => saveStep(item, api),
    done: (summary) => ({
      title: summary.resolved === summary.total ? 'Tudo resolvido' : `${summary.resolved} de ${summary.total} resolvidos`,
      description: 'Os que ficaram para depois seguem na lista.',
      confirmLabel: 'Concluir',
    }),
    labels: LABELS,
    dataTestId: 'sr',
    ...overrides,
  };
  const view = render(<SequenceResolver {...props} />, { wrapper });
  const rerender = (next: Partial<Props>): void => view.rerender(<SequenceResolver {...props} {...next} />);
  return { props, rerender, unmount: view.unmount };
}

export const stepLabel = (): string => screen.getByTestId('sr-step-label').textContent ?? '';

export const click = (testId: string): void => {
  fireEvent.click(screen.getByTestId(testId));
};

/** react-native-web routes Escape through `Modal`'s `onRequestClose`, listening for `keyup` on the document. */
export const escape = (): void => {
  act(() => {
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
  });
};

/** A promise the test settles by hand: the host's server write or inverse, held open. */
export function latch<T>(): { promise: Promise<T>; open: (value: T) => void } {
  const hands: { open: (value: T) => void } = { open: () => undefined };
  const promise = new Promise<T>((done) => {
    hands.open = done;
  });
  return { promise, open: (value) => hands.open(value) };
}
