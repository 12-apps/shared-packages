import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { EN_US_TENDER_SPLIT_COPY, PT_BR_TENDER_SPLIT_COPY, TenderSplit, type TenderOption } from '../index.native';

/**
 * One table, both builds: the same tenders, the same bill and the same taps,
 * and every word and figure on the screen, and the answer, compared. The web
 * build is imported by its file name, which the native extension order leaves
 * alone.
 */
type Tender = 'CASH' | 'CREDIT' | 'DEBIT' | 'PIX';
type Step = ['pick' | 'remove', Tender] | ['type', Tender, string];
type Split = typeof TenderSplit;

const tender = (id: Tender, givesChange = false, priceCents?: number): TenderOption<Tender> => ({ id, label: `T ${id}`, icon: null, givesChange, priceCents });
const PLAIN = [tender('CASH', true), tender('CREDIT'), tender('DEBIT'), tender('PIX')];
const PRICED = [tender('CASH', true, 8216), tender('CREDIT', false, 8470), tender('DEBIT', false, 8301), tender('PIX', false, 7520)];
/** Prices the builds must refuse alike, beside one they take. */
const ODD_PRICES = [tender('CASH', true, 0), tender('CREDIT', false, -5), tender('DEBIT', false, 10.5), tender('PIX', false, 7520)];

const CASES: [string, { cents: number; tenders?: TenderOption<Tender>[]; locale?: string; currency?: string; steps: Step[] }][] = [
  ['nothing picked', { cents: 44440, steps: [] }],
  ['one tapped', { cents: 44440, steps: [['pick', 'CASH']] }],
  ['three tapped, a cent over', { cents: 44440, steps: [['pick', 'CASH'], ['pick', 'CREDIT'], ['pick', 'DEBIT']] }],
  ['four tapped, one cent of bill', { cents: 1, steps: [['pick', 'CASH'], ['pick', 'CREDIT'], ['pick', 'DEBIT'], ['pick', 'PIX']] }],
  ['one typed, one shared', { cents: 44440, steps: [['pick', 'CASH'], ['pick', 'CREDIT'], ['type', 'CASH', '200']] }],
  ['short', { cents: 44440, steps: [['pick', 'CREDIT'], ['type', 'CREDIT', '400']] }],
  ['over', { cents: 44440, steps: [['pick', 'CREDIT'], ['type', 'CREDIT', '500,01']] }],
  ['change', { cents: 44440, steps: [['pick', 'CASH'], ['type', 'CASH', '500']] }],
  ['change beside a card', { cents: 44440, steps: [['pick', 'CREDIT'], ['type', 'CREDIT', '100'], ['pick', 'CASH'], ['type', 'CASH', '400']] }],
  ['unreadable', { cents: 44440, steps: [['pick', 'CREDIT'], ['type', 'CREDIT', '1,2,3']] }],
  ['emptied', { cents: 44440, steps: [['pick', 'CREDIT'], ['type', 'CREDIT', '']] }],
  ['typed zero', { cents: 44440, steps: [['pick', 'CASH'], ['pick', 'PIX'], ['type', 'CASH', '0']] }],
  ['a negative amount typed', { cents: 44440, steps: [['pick', 'CASH'], ['type', 'CASH', '-10']] }],
  ['removed and picked again', { cents: 44440, steps: [['pick', 'CASH'], ['pick', 'PIX'], ['type', 'CASH', '200'], ['remove', 'CASH'], ['pick', 'CASH']] }],
  ['thousands typed', { cents: 123456789, steps: [['pick', 'CASH'], ['pick', 'PIX'], ['type', 'CASH', '1.234,56']] }],
  ['a bill of zero', { cents: 0, steps: [['pick', 'CASH']] }],
  ['a negative bill', { cents: -500, steps: [['pick', 'CASH']] }],
  ['priced, nothing picked', { cents: 8470, tenders: PRICED, steps: [] }],
  ['priced, one', { cents: 8470, tenders: PRICED, steps: [['pick', 'PIX']] }],
  ['priced, four', { cents: 8470, tenders: PRICED, steps: [['pick', 'PIX'], ['pick', 'CASH'], ['pick', 'DEBIT'], ['pick', 'CREDIT']] }],
  ['priced, one typed', { cents: 8470, tenders: PRICED, steps: [['pick', 'PIX'], ['pick', 'CASH'], ['type', 'PIX', '30']] }],
  ['priced, change', { cents: 8470, tenders: PRICED, steps: [['pick', 'CASH'], ['type', 'CASH', '100']] }],
  ['prices it cannot use', { cents: 8470, tenders: ODD_PRICES, steps: [['pick', 'CREDIT'], ['pick', 'PIX']] }],
  ['the sign after the number', { cents: 8200, locale: 'de-DE', currency: 'EUR', steps: [['pick', 'CASH'], ['pick', 'PIX'], ['type', 'CASH', '30,5']] }],
  ['a currency with no decimals', { cents: 8200, locale: 'ja-JP', currency: 'JPY', steps: [['pick', 'CASH'], ['pick', 'PIX']] }],
  ['digits that are not ASCII', { cents: 8200, locale: 'ar-EG', currency: 'EGP', steps: [['pick', 'CASH'], ['pick', 'PIX']] }],
  ['en-US', { cents: 8200, locale: 'en-US', currency: 'USD', steps: [['pick', 'CREDIT'], ['pick', 'CASH'], ['type', 'CASH', '30.50']] }],
];

const isOff = (element: HTMLElement): boolean => element.getAttribute('aria-disabled') === 'true' || (element as HTMLButtonElement).disabled === true;

/** What each part of the panel says, by test id, and what confirming it answers. */
function readings(Split: Split, { cents, tenders = PLAIN, locale = 'pt-BR', currency = 'BRL', steps }: (typeof CASES)[number][1]) {
  const onConfirm = vi.fn();
  render(
    <Split
      tenders={tenders}
      totalCents={cents}
      copy={locale === 'en-US' ? EN_US_TENDER_SPLIT_COPY : PT_BR_TENDER_SPLIT_COPY}
      locale={locale}
      currency={currency}
      onConfirm={onConfirm}
      onCancel={() => undefined}
    />,
  );
  const at = (part: string): HTMLElement => screen.getByTestId(`tender-split-${part}`);
  for (const [act, id, value] of steps) {
    if (act === 'pick') fireEvent.click(at(`option-${id}`));
    if (act === 'remove') fireEvent.click(at(`picked-${id}-remove`));
    if (act === 'type') fireEvent.change(at(`picked-${id}-amount`), { target: { value } });
  }
  const said = screen.getAllByTestId(/^tender-split-/).map((element) => [
    element.dataset.testid,
    element.textContent,
    element.getAttribute('aria-label'),
    (element as HTMLInputElement).value ?? null,
  ]);
  const confirm = at('confirm');
  const bar = screen.getByRole('progressbar');
  const drawn = { said, off: isOff(confirm), bar: Math.round(Number(bar.getAttribute('aria-valuenow'))) };
  fireEvent.click(confirm);
  cleanup();
  return { ...drawn, answers: onConfirm.mock.calls };
}

describe('the web build and the native build say the same cents', () => {
  it.each(CASES)('%s', async (_name, given) => {
    const web = await vi.importActual<{ TenderSplit: Split }>('../tender-split.tsx');
    const onWeb = readings(web.TenderSplit, given);
    expect(onWeb.said.length).toBeGreaterThan(5);
    expect(readings(TenderSplit, given)).toEqual(onWeb);
  });

  it('compares two different renderers', async () => {
    const web = await vi.importActual<{ TenderSplit: Split }>('../tender-split.tsx');
    expect(web.TenderSplit).not.toBe(TenderSplit);
  });
});
