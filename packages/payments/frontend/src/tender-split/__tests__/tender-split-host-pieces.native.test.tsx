import type { BoxProps } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { Fragment, StrictMode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_TENDER_SPLIT_COPY, TenderSplit, type TenderOption, type TenderPick } from '../index.native';

/** One `below` entry, as the library types it. */
type Below = Exclude<NonNullable<BoxProps['below']>, readonly unknown[]>;

const asked = vi.hoisted(() => ({ below: [] as Below[] }));

vi.mock('@12-apps/ui/layout/Box', async (original) => {
  const { Box } = await original<typeof import('@12-apps/ui/layout/Box')>();
  return {
    Box: (props: Parameters<typeof Box>[0]) => {
      if (props.below !== undefined && 'container' in props.below) asked.below.push(props.below);
      return <Box {...props} />;
    },
  };
});

/** What a host adds around the question: its own control, its cards' width, a tender already picked. */
type Tender = 'CASH' | 'PIX';

const TENDERS: TenderOption<Tender>[] = [
  { id: 'CASH', label: 'Dinheiro', icon: null, givesChange: true },
  { id: 'PIX', label: 'Pix', icon: null, givesChange: false },
];
const PIX_ONLY = TENDERS.filter((tender) => tender.id === 'PIX');

type Props = Partial<Parameters<typeof TenderSplit<Tender>>[0]>;

const split = (props: Props): React.JSX.Element => (
  <TenderSplit
    tenders={TENDERS}
    totalCents={10000}
    copy={PT_BR_TENDER_SPLIT_COPY}
    locale="pt-BR"
    currency="BRL"
    onConfirm={() => undefined}
    onCancel={() => undefined}
    {...props}
  />
);

const at = (part: string): HTMLElement => screen.getByTestId(`tender-split-${part}`);
/** How many of a part are on screen. */
const shown = (part: string): number => screen.queryAllByTestId(`tender-split-${part}`).length;
const root = (): HTMLElement => screen.getByTestId('tender-split');

/** Every width a `tender-card` container rule was asked at, as the cards render. */
const stacked = (): Below['width'][] => asked.below.filter((below) => below.container === 'tender-card').map((below) => below.width);

afterEach(() => {
  cleanup();
  asked.below.length = 0;
});

const QUESTION = <Text testID="question">Em qual caixa?</Text>;
const before = (first: Node, second: Node): boolean =>
  (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

describe('TenderSplit beforeActions', () => {
  it('draws the host control in the panel, after the cards and before the actions', () => {
    render(split({ beforeActions: QUESTION }));
    const question = screen.getByTestId('question');
    expect(root().contains(question)).toBe(true);
    expect(before(at('option-PIX'), question)).toBe(true);
    expect(before(question, at('cancel'))).toBe(true);
    expect(before(question, at('confirm'))).toBe(true);
  });

  it('scrolls it with the cards when the actions are pinned', () => {
    render(split({ pinActions: true, beforeActions: QUESTION }));
    const question = screen.getByTestId('question');
    expect(at('cards').contains(question)).toBe(true);
    expect(at('cards').contains(at('confirm'))).toBe(false);
    expect(before(question, at('confirm'))).toBe(true);
  });
});

describe('TenderSplit headingStacksBelow', () => {
  it('puts the glyph over the name under 120px of card when the host names no width', () => {
    render(split({}));
    expect(new Set(stacked())).toEqual(new Set([120]));
  });

  it('switches at the width the host names, on a choice and on a picked card', () => {
    render(split({ headingStacksBelow: 160, initialPick: { tender: 'CASH' } }));
    expect(new Set(stacked())).toEqual(new Set([160]));
  });
});

describe('TenderSplit initialPick', () => {
  it('picks the tender for the whole bill and focuses its amount, as a tap does', async () => {
    const onPicks = vi.fn();
    render(split({ initialPick: { tender: 'CASH' }, onPicks }));
    const amount = at('picked-CASH-amount') as HTMLInputElement;
    expect(amount.value).toBe('100,00');
    await waitFor(() => expect(document.activeElement).toBe(amount));
    expect(at('confirm').textContent).toBe(PT_BR_TENDER_SPLIT_COPY.confirm('R$\u00a0100,00'));
    expect(onPicks.mock.calls).toEqual([[[{ tender: 'CASH', typed: null }]]]);
  });

  it('reports the pick once: not again on a rerender, a new initialPick or under StrictMode', () => {
    const onPicks = vi.fn();
    const view = render(<StrictMode>{split({ initialPick: { tender: 'CASH' }, onPicks })}</StrictMode>);
    view.rerender(<StrictMode>{split({ initialPick: { tender: 'CASH' }, onPicks })}</StrictMode>);
    view.rerender(<StrictMode>{split({ initialPick: { tender: 'PIX' }, onPicks })}</StrictMode>);
    expect(onPicks).toHaveBeenCalledOnce();
    expect(shown('picked-PIX')).toBe(0);
  });

  it('picks nothing and reports nothing for a tender the host does not offer', () => {
    const onPicks = vi.fn();
    render(split({ tenders: PIX_ONLY, initialPick: { tender: 'CASH' }, onPicks }));
    expect(shown('picked-CASH')).toBe(0);
    expect(shown('picked-PIX')).toBe(0);
    expect(at('confirm').textContent).toBe(PT_BR_TENDER_SPLIT_COPY.pickFirst);
    expect(onPicks).not.toHaveBeenCalled();
  });

  it('drops the pick with its tender when the list changes under it, and reports nothing more', () => {
    const onPicks = vi.fn();
    const view = render(split({ initialPick: { tender: 'CASH' }, onPicks }));
    view.rerender(split({ tenders: PIX_ONLY, initialPick: { tender: 'CASH' }, onPicks }));
    expect(shown('picked-CASH')).toBe(0);
    expect(at('confirm').textContent).toBe(PT_BR_TENDER_SPLIT_COPY.pickFirst);
    expect(onPicks).toHaveBeenCalledOnce();
  });

  it('focuses the confirm instead when the host asks, and no amount', async () => {
    // The focus draws the button's ring, which settles after the render.
    await act(async () => void render(split({ initialPick: { tender: 'PIX', focus: 'confirm' } })));
    expect(at('picked-PIX-amount')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(at('confirm')));
  });

  it('tries the confirm once: one that opens later takes no focus', async () => {
    // A host that holds the picks and does not take the initial one.
    const view = render(split({ picks: [], initialPick: { tender: 'PIX', focus: 'confirm' } }));
    expect(at('option-PIX')).toBeTruthy();
    await act(async () => void view.rerender(split({ picks: [{ tender: 'PIX', typed: null }], initialPick: { tender: 'PIX', focus: 'confirm' } })));
    expect(at('picked-PIX-amount')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(document.body));
  });

  it('makes the same pick when the host holds the picks', async () => {
    const seen = vi.fn();
    function Host(): React.JSX.Element {
      const [picks, setPicks] = useState<TenderPick<Tender>[]>([]);
      return split({
        picks,
        onPicks: (next) => {
          seen(next);
          setPicks(next);
        },
        initialPick: { tender: 'CASH' },
      });
    }
    render(<Host />);
    await waitFor(() => expect(document.activeElement).toBe(at('picked-CASH-amount')));
    expect(seen.mock.calls).toEqual([[[{ tender: 'CASH', typed: null }]]]);
  });

  it.each(['amount', 'confirm'] as const)('leaves the picks a host already holds alone, with the focus asked on the %s', async (focus) => {
    const onPicks = vi.fn();
    const picks: TenderPick<Tender>[] = [{ tender: 'PIX', typed: '30,00' }];
    await act(async () => void render(<StrictMode>{split({ picks, onPicks, initialPick: { tender: 'CASH', focus } })}</StrictMode>));
    expect(shown('picked-CASH')).toBe(0);
    expect((at('picked-PIX-amount') as HTMLInputElement).value).toBe('30,00');
    expect(onPicks).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(document.body));
  });

  it('takes no focus when the pick the host already holds is the initial one', async () => {
    const onPicks = vi.fn();
    await act(async () => void render(split({ picks: [{ tender: 'PIX', typed: null }], onPicks, initialPick: { tender: 'PIX', focus: 'confirm' } })));
    expect((at('picked-PIX-amount') as HTMLInputElement).value).toBe('100,00');
    expect(onPicks).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(document.body));
  });

  it('picks nothing when the only pick the host holds is a tender no longer offered', async () => {
    const onPicks = vi.fn();
    await act(async () => void render(split({ tenders: PIX_ONLY, picks: [{ tender: 'CASH', typed: null }], onPicks, initialPick: { tender: 'PIX' } })));
    expect(shown('picked-PIX')).toBe(0);
    expect(at('confirm').textContent).toBe(PT_BR_TENDER_SPLIT_COPY.pickFirst);
    expect(onPicks).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(document.body));
  });

  it('comes back as it was when a host that holds the picks mounts it again', async () => {
    const seen = vi.fn();
    function Host({ mount }: { mount: number }): React.JSX.Element {
      const [picks, setPicks] = useState<TenderPick<Tender>[]>([{ tender: 'PIX', typed: null }]);
      const panel = split({
        picks,
        onPicks: (next) => {
          seen(next);
          setPicks(next);
        },
        initialPick: { tender: 'CASH' },
      });
      return <Fragment key={mount}>{panel}</Fragment>;
    }
    const view = render(<Host mount={1} />);
    await act(async () => void view.rerender(<Host mount={2} />));
    expect(shown('picked-CASH')).toBe(0);
    expect((at('picked-PIX-amount') as HTMLInputElement).value).toBe('100,00');
    expect(seen).not.toHaveBeenCalled();
  });
});

describe('TenderSplit surface', () => {
  // A native dialog or sheet paints `palette.background.paper` in both schemes,
  // with no lift over it, and so does the pinned foot (`bg="paper"`).
  it.each([false, true])('draws the same for flat and raised (pinned: %s)', (pinActions) => {
    const drawn = (surface: Props['surface']): string => {
      const { container, unmount } = render(split({ pinActions, surface }));
      const html = container.innerHTML;
      unmount();
      return html;
    };
    expect(drawn('raised')).toBe(drawn('flat'));
  });
});
