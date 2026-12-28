/**
 * The native CardKit: the same contract the web test (`__tests__/card-kit.test.tsx`)
 * holds, on the native renderers, plus what only native does: the shared error
 * is a bottom `FixedLayer` holding a danger `Alert`, closed by its own button or
 * after `autoHideMs`, the timer restarting on every failure.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement, forwardRef, useState, type ComponentType, type JSX } from 'react';
import { StyleSheet, Text as RNText, type TextStyle, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_CONFIRM_ACTION_COPY } from '../../../pt-BR';

import {
  BodyHeading,
  CardActionsProvider,
  CardKebab,
  DetailColumns,
  Fact,
  Ledger,
  rowActionsToMenuItems,
  TagList,
  useCardActions,
  useRemoveConfirm,
  useRowConfirm,
} from './index.native';

// jsdom drops `font-variant` without a trace: only the props a `Text` was given can tell.
const { textSpy } = vi.hoisted(() => ({ textSpy: vi.fn<(props: Record<string, unknown>) => void>() }));
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Real = actual.Text as unknown as ComponentType<Record<string, unknown>>;
  const Spied = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    textSpy(props);
    return createElement(Real, { ...props, ref });
  });
  return { ...actual, Text: Spied };
});

interface Row extends Record<string, unknown> {
  id: string;
  name: string;
}

const ROW: Row = { id: 'r1', name: 'First' };
const SECOND: Row = { id: 'r2', name: 'Second' };

afterEach(() => {
  vi.useRealTimers();
});

describe('the kebab and its items', () => {
  it('N1: opens the items a row action list becomes, firing with THIS row', async () => {
    const onSelect = vi.fn();
    const items = rowActionsToMenuItems<Row>([{ id: 'edit', label: 'Edit', onSelect }], ROW);
    render(<CardKebab menuLabel="Row actions" items={items} />);
    fireEvent.click(screen.getByRole('button', { name: 'Row actions' }));
    fireEvent.click(await screen.findByText('Edit'));
    expect(onSelect).toHaveBeenCalledWith([ROW]);
  });
});

describe('the expanded body parts', () => {
  it('N2: an empty run of tags says the consumer’s sentence', () => {
    render(<TagList items={[]} empty="No permissions yet" />);
    expect(screen.getByText('No permissions yet')).toBeInTheDocument();
  });

  it('N3: a run of tags draws each item once', async () => {
    render(<TagList items={['orders:read', 'orders:write']} empty="none" />);
    expect(screen.getByText('orders:read')).toBeInTheDocument();
    expect(screen.getByText('orders:write')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('none')).not.toBeInTheDocument());
  });

  it('N4: a ledger draws every line and its total, the figures as given', () => {
    render(
      <Ledger
        lines={[
          { label: 'Subtotal', value: 'R$ 10,00' },
          { label: 'Desconto', value: '- R$ 2,00', tone: 'info' },
        ]}
        total={{ label: 'Total', value: 'R$ 8,00' }}
      />,
    );
    for (const text of ['Subtotal', 'R$ 10,00', 'Desconto', '- R$ 2,00', 'Total', 'R$ 8,00']) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });

  it('N5: a detail split, a fact and a body heading place what they are given', () => {
    render(
      <DetailColumns
        left={
          <>
            <BodyHeading>Detalhes</BodyHeading>
            <Fact label="Código" value="ABC-1" />
          </>
        }
        right={<Fact label="Estoque" value="12" />}
      />,
    );
    for (const text of ['Detalhes', 'Código', 'ABC-1', 'Estoque', '12']) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });

  /** react-native-web draws every `Text` with `dir="auto"`, and a `View` without it. */
  const IN_A_TEXT = '[dir="auto"]';
  const status = (id: string): JSX.Element => (
    <View testID={id}>
      <RNText>Ativo</RNText>
    </View>
  );

  it('N5b: a bare string or number in a detail slot is drawn inside a Text, never loose in a View', () => {
    render(<DetailColumns left="Só o código" right={42} />);
    expect(screen.getByText('Só o código', { selector: IN_A_TEXT })).toBeInTheDocument();
    expect(screen.getByText('42', { selector: IN_A_TEXT })).toBeInTheDocument();
  });

  it('N5c: an element value of a fact or a ledger is drawn as given, never nested inside a Text', () => {
    render(
      <>
        <Fact label="Situação" value={status('fact-value')} />
        <Ledger lines={[{ label: 'Imposto', value: status('line-value') }]} total={{ label: 'Total', value: status('total-value') }} />
      </>,
    );
    for (const id of ['fact-value', 'line-value', 'total-value']) {
      expect(screen.getByTestId(id).closest(IN_A_TEXT)).toBeNull();
    }
    expect(screen.getByText('Situação', { selector: IN_A_TEXT })).toBeInTheDocument();
  });

  it('N5e: a fragment or an array of text reads as one Text; a run of elements flows in a row', () => {
    render(
      <>
        <Fact label="Itens" value={<>{3} itens</>} />
        <Ledger
          lines={[{ label: 'Subtotal', value: ['R$ ', '10'] }]}
          total={{
            label: 'Total',
            value: (
              <>
                {status('chip-a')}
                {status('chip-b')}
              </>
            ),
          }}
        />
      </>,
    );
    expect(screen.getByText('3 itens', { selector: IN_A_TEXT })).toBeInTheDocument();
    expect(screen.getByText('R$ 10', { selector: IN_A_TEXT })).toBeInTheDocument();
    const row = screen.getByTestId('chip-a').parentElement;
    expect(row).toBe(screen.getByTestId('chip-b').parentElement);
    expect(row?.closest(IN_A_TEXT)).toBeNull();
    expect(row).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap' });
  });

  it('N5e: the text run of a mixed value is set as the part sets its plain text', () => {
    // A value mixing text and an element: its text run is drawn as the plain-text
    // branch draws it (13px for a fact or ledger line, tabular figures on the ledger).
    render(
      <>
        <Fact label="Itens" value={<>3 itens{status('mix-fact')}</>} />
        <Fact label="Plano" value="Anual" />
        <Ledger
          lines={[
            { label: 'Subtotal', value: <>R$ 10{status('mix-line')}</> },
            { label: 'Frete', value: 'R$ 5' },
          ]}
          total={{ label: 'Total', value: <>R$ 15{status('mix-total')}</> }}
        />
        <Ledger lines={[]} total={{ label: 'Pago', value: 'R$ 0' }} />
      </>,
    );
    /** The flattened style of the last `Text` that said `words`. */
    const styleOf = (words: string): TextStyle => {
      const calls = textSpy.mock.calls.filter(([props]) => [props.children].flat().join('') === words);
      return StyleSheet.flatten(calls[calls.length - 1]?.[0].style as TextStyle);
    };
    const metrics = ({ fontSize, lineHeight, fontWeight, letterSpacing, fontVariant }: TextStyle) => ({
      fontSize,
      lineHeight,
      fontWeight,
      letterSpacing,
      fontVariant,
    });
    expect(styleOf('3 itens').fontSize).toBe(13);
    expect(metrics(styleOf('3 itens'))).toEqual(metrics(styleOf('Anual')));
    expect(styleOf('R$ 10')).toMatchObject({ fontSize: 13, fontVariant: ['tabular-nums'] });
    expect(metrics(styleOf('R$ 10'))).toEqual(metrics(styleOf('R$ 5')));
    expect(styleOf('R$ 15').fontVariant).toEqual(['tabular-nums']);
    expect(metrics(styleOf('R$ 15'))).toEqual(metrics(styleOf('R$ 0')));
  });

  it('N5f: a fact value with no spaces stretches across its column; only an element row is end-aligned', () => {
    // jsdom lays nothing out, so the width cannot be measured here: the harness
    // shots measure it. What decides it is checked instead: an end-aligned
    // (`align-items: flex-end`) holder sizes the Text to its one unbreakable word,
    // which then runs off the left edge; a stretching holder lets it wrap.
    const word = 'PIPOCAXSUPERCOMBOGRANDEREFRIGERANTEBORDARECHEADA2026';
    render(
      <>
        <Fact label="Código" value={word} />
        <Fact label="Situação" value={status('fact-chip')} />
      </>,
    );
    expect(screen.getByText(word, { selector: IN_A_TEXT }).parentElement).not.toHaveStyle({ alignItems: 'flex-end' });
    expect(screen.getByTestId('fact-chip').parentElement).toHaveStyle({ flexDirection: 'row', justifyContent: 'flex-end' });
  });

  it('N5d: a string value of a fact or a ledger is still set in its Text', () => {
    render(
      <>
        <Fact label="Código" value="ABC-1" />
        <Ledger lines={[{ label: 'Subtotal', value: 'R$ 10,00' }]} total={{ label: 'Total', value: 'R$ 8,00' }} />
      </>,
    );
    for (const text of ['ABC-1', 'R$ 10,00', 'R$ 8,00']) {
      expect(screen.getByText(text, { selector: IN_A_TEXT })).toBeInTheDocument();
    }
  });
});

/** Raises a failure through the context, as a kind menu does. */
function Failing({ message }: { message: string }): JSX.Element {
  const { tenantSlug, notifyError } = useCardActions();
  return (
    <button type="button" onClick={() => notifyError(message)}>
      Fail in {tenantSlug}
    </button>
  );
}

const provider = (children: JSX.Element, extra: { autoHideMs?: number; onError?: (title: string, message: string) => void } = {}) => (
  <CardActionsProvider tenantSlug="acme" onRefresh={vi.fn()} errorTitle="Action failed" errorDismissLabel="Fechar o aviso" {...extra}>
    {children}
  </CardActionsProvider>
);

describe('the ambient wiring', () => {
  it('N6: hands a menu the tenant it acts inside', () => {
    render(provider(<Failing message="x" />));
    expect(screen.getByText('Fail in acme')).toBeInTheDocument();
  });

  it('N7: draws one danger alert for a failure, closed by its own button', async () => {
    render(provider(<Failing message="Still in use." />));
    await waitFor(() => expect(screen.queryByTestId('card-action-error')).not.toBeInTheDocument());
    fireEvent.click(screen.getByText('Fail in acme'));
    expect(screen.getByTestId('card-action-error')).toHaveTextContent('Still in use.');
    expect(screen.getByTestId('card-action-error')).toHaveTextContent('Action failed');
    fireEvent.click(screen.getByRole('button', { name: 'Fechar o aviso' }));
    await waitFor(() => expect(screen.queryByTestId('card-action-error')).not.toBeInTheDocument());
  });

  it('N8: closes the alert after autoHideMs, and a second failure restarts the wait', async () => {
    vi.useFakeTimers();
    render(provider(<Failing message="Still in use." />, { autoHideMs: 1000 }));
    fireEvent.click(screen.getByText('Fail in acme'));
    act(() => {
      vi.advanceTimersByTime(800);
    });
    fireEvent.click(screen.getByText('Fail in acme'));
    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(screen.getByTestId('card-action-error')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(250);
    });
    vi.useRealTimers();
    await waitFor(() => expect(screen.queryByTestId('card-action-error')).not.toBeInTheDocument());
  });

  it('N9: hands a failure to the host channel and draws no alert of its own', async () => {
    const onError = vi.fn();
    render(provider(<Failing message="Still in use." />, { onError }));
    fireEvent.click(screen.getByText('Fail in acme'));
    expect(onError).toHaveBeenCalledWith('Action failed', 'Still in use.');
    await waitFor(() => expect(screen.queryByTestId('card-action-error')).not.toBeInTheDocument());
  });

  it('N10: THROWS outside a provider instead of answering a silent no-op', () => {
    const noise = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Failing message="x" />)).toThrow(/CardActionsProvider/);
    noise.mockRestore();
  });
});

function RemoveMenu({ result }: { result: { ok: boolean; error?: string } }): JSX.Element {
  const remove = useRemoveConfirm({
    copy: PT_BR_CONFIRM_ACTION_COPY,
    write: () => Promise.resolve(result),
    title: 'Delete it?',
    entityName: ROW.name,
    description: 'It leaves the list.',
    confirmText: 'Delete',
    fallbackError: 'Could not delete.',
    dataTestId: 'remove-confirm',
  });
  return (
    <>
      <button type="button" onClick={remove.request}>
        Open
      </button>
      {remove.dialog}
    </>
  );
}

describe('confirm before removing, from a menu', () => {
  it('N11: writes NOTHING until the operator confirms, then re-reads the list', async () => {
    const onRefresh = vi.fn();
    render(
      <CardActionsProvider tenantSlug="acme" onRefresh={onRefresh} errorTitle="Action failed" errorDismissLabel="Fechar o aviso">
        <RemoveMenu result={{ ok: true }} />
      </CardActionsProvider>,
    );
    fireEvent.click(screen.getByText('Open'));
    expect(screen.getByTestId('remove-confirm-description')).toHaveTextContent('First');
    expect(onRefresh).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByTestId('remove-confirm-confirm-button'));
    });
    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));
  });

  it('N12: keeps the popup OPEN on a refusal and reports it in the shared alert too', async () => {
    render(provider(<RemoveMenu result={{ ok: false, error: 'Still in use.' }} />));
    fireEvent.click(screen.getByText('Open'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('remove-confirm-confirm-button'));
    });
    expect(await screen.findByTestId('remove-confirm-error')).toHaveTextContent('Still in use.');
    expect(screen.getByTestId('remove-confirm-confirm-button')).toBeInTheDocument();
    expect(screen.getByTestId('card-action-error')).toHaveTextContent('Still in use.');
  });
});

function SelectionHarness({ rows }: { rows: Row[] }): JSX.Element {
  const [written, setWritten] = useState('');
  const confirm = useRowConfirm<Row>({
    write: (selected) => {
      setWritten(selected.map((row) => row.name).join(','));
      return Promise.resolve();
    },
    describe: (selected) => ({
      title: selected.length === 1 ? 'Delete it?' : `Delete ${selected.length}?`,
      description: 'It leaves the list.',
      confirmText: 'Delete',
    }),
    dataTestId: 'row-confirm',
    errorText: 'Não foi possível excluir.',
    copy: PT_BR_CONFIRM_ACTION_COPY,
  });
  return (
    <>
      <button type="button" onClick={() => confirm.request(rows)}>
        Ask
      </button>
      <span data-testid="written">{written}</span>
      {confirm.dialog}
    </>
  );
}

describe('confirm a selection, from a grid', () => {
  it('N13: describes the popup from the selection and writes exactly it', async () => {
    render(<SelectionHarness rows={[ROW, SECOND]} />);
    fireEvent.click(screen.getByText('Ask'));
    expect(screen.getByText('Delete 2?')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByTestId('row-confirm-confirm-button'));
    });
    await waitFor(() => expect(screen.getByTestId('written')).toHaveTextContent('First,Second'));
  });

  it('N14: opens nothing for an empty selection', async () => {
    render(<SelectionHarness rows={[]} />);
    fireEvent.click(screen.getByText('Ask'));
    await waitFor(() => expect(screen.queryByTestId('row-confirm-confirm-button')).not.toBeInTheDocument());
  });
});
