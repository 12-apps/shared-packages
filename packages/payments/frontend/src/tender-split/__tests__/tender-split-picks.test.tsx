// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_TENDER_SPLIT_COPY, TenderSplit, readTenderSplit, type TenderOption, type TenderPick } from '../index';

/** The picks in the host's hands (`picks`, `onPicks`). */
type Tender = 'CASH' | 'PIX';
type Picks = TenderPick<Tender>[];

const TENDERS: TenderOption<Tender>[] = [
  { id: 'CASH', label: 'Dinheiro', icon: null, givesChange: true },
  { id: 'PIX', label: 'Pix', icon: null, givesChange: false },
];
const PIX_TYPED: Picks = [{ tender: 'PIX', typed: '120,00' }];

type Props = Partial<Parameters<typeof TenderSplit<Tender>>[0]>;

const split = (props: Props): React.JSX.Element => (
  <TenderSplit
    tenders={TENDERS}
    totalCents={10000}
    copy={PT_BR_TENDER_SPLIT_COPY}
    locale="pt-BR"
    currency="BRL"
    onConfirm={() => undefined}
    {...props}
  />
);

const at = (part: string): HTMLElement => screen.getByTestId(`tender-split-${part}`);
const pick = (tender: Tender): void => void fireEvent.click(at(`option-${tender}`));
const amount = (tender: Tender): HTMLInputElement => at(`picked-${tender}-amount`) as HTMLInputElement;
const enter = (tender: Tender, value: string): void => void fireEvent.change(amount(tender), { target: { value } });

/** A host that holds the picks, hides the panel, and puts an amount back. */
function Host(): React.JSX.Element {
  const [picks, setPicks] = useState<Picks>([]);
  const [shown, setShown] = useState(true);
  return (
    <>
      <button onClick={() => setShown((now) => !now)}>toggle</button>
      <button onClick={() => setPicks([{ tender: 'CASH', typed: '30,00' }])}>put back</button>
      <button onClick={() => setPicks([])}>clear</button>
      {shown ? split({ picks, onPicks: setPicks }) : null}
    </>
  );
}

afterEach(cleanup);

describe('TenderSplit with the picks held by the host', () => {
  it('reports every tap, keystroke and removal, and still keeps its own picks', () => {
    const onPicks = vi.fn();
    render(split({ onPicks }));
    pick('CASH');
    pick('PIX');
    enter('CASH', '30,00');
    fireEvent.click(at('picked-PIX-remove'));

    expect(onPicks.mock.calls.map(([picks]) => picks)).toEqual([
      [{ tender: 'CASH', typed: null }],
      [{ tender: 'CASH', typed: null }, { tender: 'PIX', typed: null }],
      [{ tender: 'CASH', typed: '30,00' }, { tender: 'PIX', typed: null }],
      [{ tender: 'CASH', typed: '30,00' }],
    ]);
    expect(amount('CASH').value).toBe('30,00');
  });

  it('draws what the host holds, not what was tapped', () => {
    const onPicks = vi.fn();
    render(split({ picks: [], onPicks }));
    pick('CASH');
    expect(onPicks).toHaveBeenCalledWith([{ tender: 'CASH', typed: null }]);
    expect(at('option-CASH')).toBeTruthy();
  });

  it('comes back with its amounts after being taken away', async () => {
    render(<Host />);
    pick('CASH');
    enter('CASH', '30,00');
    pick('PIX');
    fireEvent.click(screen.getByText('toggle'));
    await waitFor(() => expect(screen.queryByTestId('tender-split')).toBeNull());
    fireEvent.click(screen.getByText('toggle'));
    expect(amount('CASH').value).toBe('30,00');
    expect(amount('PIX').value).toBe('70,00');
  });

  it('takes an amount the host puts back', () => {
    render(<Host />);
    pick('CASH');
    enter('CASH', '30,007891');
    fireEvent.click(screen.getByText('put back'));
    expect(amount('CASH').value).toBe('30,00');
  });

  it('leaves the focus alone for picks the host brought, and moves it for one tapped here', async () => {
    render(<Host />);
    fireEvent.click(screen.getByText('put back'));
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    pick('PIX');
    await waitFor(() => expect(document.activeElement).toBe(amount('PIX')));
  });

  it('leaves the focus alone when the host clears and puts back the tender last tapped here', async () => {
    render(<Host />);
    pick('CASH');
    await waitFor(() => expect(document.activeElement).toBe(amount('CASH')));
    fireEvent.click(screen.getByText('clear'));
    expect(at('option-CASH')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    fireEvent.click(screen.getByText('put back'));
    expect(amount('CASH').value).toBe('30,00');
    await waitFor(() => expect(document.activeElement).toBe(document.body));
  });

  it('lets the host read which tender passed the bill, by how much', () => {
    render(split({ picks: PIX_TYPED }));
    expect((at('confirm').textContent ?? '').replace(/\s/gu, ' ')).toBe('Passou R$ 20,00');
    expect(readTenderSplit(PIX_TYPED, 10000, (tender) => tender === 'CASH')).toMatchObject({ outcome: 'OVER', restCents: -2000 });
  });
});
