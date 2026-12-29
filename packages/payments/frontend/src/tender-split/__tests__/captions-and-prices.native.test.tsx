import { Text } from '@12-apps/ui/typography/Text';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PT_BR_TENDER_SPLIT_COPY, TenderSplit, type TenderOption } from '../index.native';

type Tender = 'CASH' | 'CREDIT';

const CASH: TenderOption<Tender> = { id: 'CASH', label: 'Dinheiro', icon: null, givesChange: true };
const CREDIT: TenderOption<Tender> = { id: 'CREDIT', label: 'Crédito', icon: null, givesChange: false };

function mount(tenders: TenderOption<Tender>[], totalCents = 44440) {
  const onConfirm = vi.fn();
  const { container } = render(
    <TenderSplit tenders={tenders} totalCents={totalCents} copy={PT_BR_TENDER_SPLIT_COPY} locale="pt-BR" currency="BRL" onConfirm={onConfirm} />,
  );
  return { container, onConfirm };
}

const at = (part: string): HTMLElement => screen.getByTestId(`tender-split-${part}`);
const pick = (tender: Tender, typed?: string): void => {
  fireEvent.click(at(`option-${tender}`));
  if (typed !== undefined) fireEvent.change(at(`picked-${tender}-amount`), { target: { value: typed } });
};

/** The quieter ink a caption fades to in each colour the panel writes in, as `Text` draws it. */
const quietInks = (): string[] => {
  const { container, unmount } = render(
    <>{(['neutral', 'secondary', 'success', 'danger'] as const).map((color) => <Text key={color} variant="caption" color={color}>{color}</Text>)}</>,
  );
  const inks = [...container.children].map((element) => (element as HTMLElement).style.color);
  unmount();
  expect(new Set(inks).size).toBe(4);
  return inks;
};

/** The texts of the panel drawn under full ink: a caption's quieter ink, or an opacity, their own or a parent's; a disabled control is not held to it. */
const faded = (container: HTMLElement, quiet = quietInks()): string[] =>
  [...container.querySelectorAll<HTMLElement>('*')]
    .filter((element) => quiet.includes(element.style.color) || Number(getComputedStyle(element).opacity || '1') < 1)
    .filter((element) => (element.textContent ?? '') !== '' && element.closest('[aria-disabled="true"]') === null)
    .map((element) => element.textContent ?? '');

describe('the small text on native', () => {
  const PRICED = [{ ...CASH, priceCents: 42000 }, CREDIT];
  const STATES: [string, TenderOption<Tender>[], [Tender, string?][], string][] = [
    ['nothing picked, with a price', PRICED, [], 'R$ 420,00'],
    ['two sharing the bill', [CASH, CREDIT], [['CASH'], ['CREDIT']], 'dividido'],
    ['the bill covered', [CASH, CREDIT], [['CASH']], 'Fechou'],
    ['short', [CASH, CREDIT], [['CREDIT', '400']], 'Falta R$ 44,40'],
    ['over', [CASH, CREDIT], [['CREDIT', '500']], 'Passou R$ 55,60'],
    ['change to give', [CASH, CREDIT], [['CASH', '500']], 'Troco'],
  ];

  // A caption takes a quieter ink unless told not to; a sum of money here is read at a glance.
  it.each(STATES)('is drawn at full ink: %s', (_state, tenders, picks, said) => {
    const { container } = mount(tenders);
    picks.forEach(([tender, typed]) => pick(tender, typed));
    expect((container.textContent ?? '').replace(/\s/gu, ' ')).toContain(said);
    expect(faded(container)).toEqual([]);
  });
});

describe('a price of zero on native', () => {
  it('is no price: the card names none and the tender pays the full bill', () => {
    const { onConfirm } = mount([{ ...CASH, priceCents: 0 }, CREDIT]);
    expect(at('option-CASH').textContent).toBe('Dinheiro');
    pick('CASH');
    expect((at('confirm').textContent ?? '').replace(/\s/gu, ' ')).toBe('Confirmar R$ 444,40');
    fireEvent.click(at('confirm'));
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith({ legs: [{ tender: 'CASH' }], changeCents: 0 });
  });
});
