import { BoxForm } from '@12-apps/ui/layout/BoxForm';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import * as native from '../index.native';
import { PT_BR_TENDER_SPLIT_COPY, TenderSplit, type TenderOption } from '../index.native';

/**
 * The web panel's own cases (`tender-split.test.tsx`,
 * `tender-split-prices.test.tsx`) through `@12-apps/ui`'s NATIVE pieces, drawn
 * by react-native-web: the same taps, the same words, the same cents.
 */
type Tender = 'CASH' | 'CREDIT' | 'DEBIT' | 'PIX';

const CASH: TenderOption<Tender> = { id: 'CASH', label: 'Dinheiro', icon: null, givesChange: true };
const CREDIT: TenderOption<Tender> = { id: 'CREDIT', label: 'Cartão de crédito', icon: null, givesChange: false };
const DEBIT: TenderOption<Tender> = { id: 'DEBIT', label: 'Cartão de débito', icon: null, givesChange: false };
const PIX: TenderOption<Tender> = { id: 'PIX', label: 'Pix', icon: null, givesChange: false };
const TENDERS = [CASH, CREDIT, DEBIT];

type Props = Partial<Parameters<typeof TenderSplit<Tender>>[0]>;

const split = (props: Props, onConfirm: Props['onConfirm']): React.JSX.Element => (
  <TenderSplit
    tenders={TENDERS}
    totalCents={44440}
    copy={PT_BR_TENDER_SPLIT_COPY}
    locale="pt-BR"
    currency="BRL"
    onConfirm={onConfirm ?? (() => undefined)}
    {...props}
  />
);

function mount(props: Props = {}) {
  const onConfirm = vi.fn();
  const view = render(split(props, onConfirm));
  return { onConfirm, container: view.container, again: (next: Props) => view.rerender(split(next, onConfirm)) };
}

const at = (part: string): HTMLElement => screen.getByTestId(`tender-split-${part}`);
const absent = (part: string): boolean => screen.queryAllByTestId(`tender-split-${part}`).length === 0;
const amount = (tender: Tender): HTMLInputElement => at(`picked-${tender}-amount`) as HTMLInputElement;
/** Intl puts a no-break space after "R$"; compare on plain spaces. */
const read = (part: string): string => (at(part).textContent ?? '').replace(/\s/gu, ' ');
const disabled = (part: string): boolean => at(part).getAttribute('aria-disabled') === 'true';
const pick = (...tenders: Tender[]): void => tenders.forEach((tender) => fireEvent.click(at(`option-${tender}`)));
const remove = (tender: Tender): void => void fireEvent.click(at(`picked-${tender}-remove`));
const enter = (tender: Tender, value: string): void => void fireEvent.change(amount(tender), { target: { value } });

describe('the entry', () => {
  it('hands the web entry’s names, and no web renderer', async () => {
    const web = await vi.importActual<object>('../index.ts');
    expect(Object.keys(native).sort()).toEqual(Object.keys(web).sort());
    expect(mount().container.innerHTML).not.toContain('Mui');
  });
});

describe('TenderSplit on native', () => {
  it('asks for a tender before anything can be confirmed', () => {
    const { onConfirm } = mount();
    expect(disabled('confirm')).toBe(true);
    expect(read('confirm')).toBe('Escolha a forma');
    expect(read('rest')).toBe('Falta R$ 444,40');
    expect(read('launched')).toBe('Lançado R$ 0,00');
    fireEvent.click(at('confirm'));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('gives one tapped tender the whole bill and confirms it as the rest', () => {
    const { onConfirm } = mount();
    pick('CASH');
    expect(amount('CASH').value).toBe('444,40');
    expect(read('rest')).toBe('Fechou');
    expect(read('confirm')).toBe('Confirmar R$ 444,40');
    fireEvent.click(at('confirm'));
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith({ legs: [{ tender: 'CASH' }], changeCents: 0 });
  });

  it('splits in three, the leftover cent to the last tapped', () => {
    mount();
    pick('CASH', 'CREDIT', 'DEBIT');
    expect([amount('CASH').value, amount('CREDIT').value, amount('DEBIT').value]).toEqual(['148,13', '148,13', '148,14']);
    expect(read('picked-DEBIT')).toContain('dividido');
  });

  it('keeps a typed amount and shares what it leaves', () => {
    const { onConfirm } = mount();
    pick('CASH', 'CREDIT');
    enter('CASH', '200');
    expect(amount('CREDIT').value).toBe('244,40');
    expect(read('picked-CASH')).not.toContain('dividido');
    fireEvent.click(at('confirm'));
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith({
      legs: [{ tender: 'CASH', amountCents: 20000 }, { tender: 'CREDIT' }],
      changeCents: 0,
    });
  });

  it('says what is missing and refuses', () => {
    const { onConfirm } = mount();
    pick('CREDIT');
    enter('CREDIT', '400');
    expect([read('rest'), read('confirm'), disabled('confirm')]).toEqual(['Falta R$ 44,40', 'Falta R$ 44,40', true]);
    fireEvent.click(at('confirm'));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('says what is over for a tender that gives no change, and refuses', () => {
    mount();
    pick('CREDIT');
    enter('CREDIT', '500');
    expect([read('rest'), read('confirm'), disabled('confirm')]).toEqual(['Passou R$ 55,60', 'Passou R$ 55,60', true]);
    expect(absent('change')).toBe(true);
  });

  it('refuses an amount it cannot read', () => {
    mount();
    pick('CREDIT');
    enter('CREDIT', 'abc');
    expect([read('confirm'), disabled('confirm')]).toEqual(['Valor inválido', true]);
  });

  it('shows the change of cash typed above the bill and sends the bill', () => {
    const { onConfirm } = mount();
    pick('CASH');
    enter('CASH', '500');
    expect(read('change')).toBe('TrocoR$ 55,60');
    fireEvent.click(at('confirm'));
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith({ legs: [{ tender: 'CASH', amountCents: 44440 }], changeCents: 5560 });
  });

  it('lets a typed amount go only with its card', () => {
    mount();
    pick('CASH', 'CREDIT');
    enter('CASH', '200');
    remove('CASH');
    expect(amount('CREDIT').value).toBe('444,40');
    pick('CASH');
    expect(amount('CASH').value).toBe('222,20');
  });

  it('reads the first key typed over a selected share', () => {
    mount();
    pick('CASH', 'CREDIT');
    enter('CREDIT', '222,205');
    expect([amount('CREDIT').value, amount('CASH').value]).toEqual(['5', '439,40']);
  });

  it('puts the cursor in the amount from the hint under it, and adds no control of its own', async () => {
    mount();
    pick('CASH');
    act(() => amount('CASH').blur());
    fireEvent.click(screen.getByText('dividido'));
    await waitFor(() => expect(document.activeElement).toBe(amount('CASH')));
    const controls = at('picked-CASH').querySelectorAll('button, input, [role="button"], [tabindex="0"]');
    expect([...controls]).toEqual([at('picked-CASH-remove'), amount('CASH')]);
  });

  it('keeps what is typed, and types on, after a tap beside the amount', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(at('option-CASH'));
    const target = amount('CASH').closest('[role="presentation"]') as HTMLElement;
    await user.clear(amount('CASH'));
    await user.keyboard('123');
    await user.click(target);
    await user.keyboard('4');
    expect(amount('CASH').value).toBe('1234');
    act(() => amount('CASH').blur());
    await user.click(target);
    await waitFor(() => expect(document.activeElement).toBe(amount('CASH')));
    await user.keyboard('5');
    expect(amount('CASH').value).toBe('5');
    // A press on the field itself stays the browser's: it places the caret and drags a selection.
    expect(fireEvent.mouseDown(amount('CASH'))).toBe(true);
  });

  it('leaves the form around it unsent by a tap on the amount', () => {
    const onSubmit = vi.fn();
    render(<BoxForm onSubmit={onSubmit}>{split({}, undefined)}</BoxForm>);
    pick('CASH');
    fireEvent.click(screen.getByText('dividido'));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('moves the focus to the amount picked, and back to the choice removed', async () => {
    mount();
    pick('CASH');
    await waitFor(() => expect(document.activeElement).toBe(amount('CASH')));
    remove('CASH');
    await waitFor(() => expect(document.activeElement).toBe(at('option-CASH')));
  });

  it('draws the amount against the end of its card, in the medium weight', () => {
    mount();
    pick('CASH');
    expect(amount('CASH').style.textAlign).toBe('right');
    expect(amount('CASH').style.fontWeight).toBe('500');
  });

  it('names every field and every remove control', () => {
    mount();
    pick('CREDIT');
    expect(amount('CREDIT').getAttribute('aria-label')).toBe('Valor em Cartão de crédito');
    expect(at('picked-CREDIT-remove').getAttribute('aria-label')).toBe('Tirar Cartão de crédito');
    expect(amount('CREDIT').getAttribute('inputmode')).toBe('decimal');
    expect(screen.getByRole('progressbar', { name: 'Quanto da conta já foi lançado' })).toBeTruthy();
  });

  it('drops a tender the host withdrew mid-question from the screen and the answer', () => {
    const { onConfirm, again } = mount();
    pick('CASH', 'CREDIT');
    again({ tenders: [CREDIT, DEBIT] });
    expect(absent('picked-CASH')).toBe(true);
    expect(amount('CREDIT').value).toBe('444,40');
    fireEvent.click(at('confirm'));
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith({ legs: [{ tender: 'CREDIT' }], changeCents: 0 });
  });

  it('draws the cancel only for a host that handles it', () => {
    mount();
    expect(absent('cancel')).toBe(true);
    const onCancel = vi.fn();
    screen.getByTestId('tender-split');
    mount({ onCancel, dataTestId: 'other' });
    fireEvent.click(screen.getByTestId('other-cancel'));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('keeps an icon the host passes, hidden from a screen reader', () => {
    mount({ tenders: [{ ...CASH, icon: <i data-testid="glyph" /> }] });
    expect(screen.getByTestId('glyph').closest('[aria-hidden="true"]')).not.toBeNull();
  });
});

describe('pinActions on native', () => {
  const holds = (outer: string, inner: string): boolean => at(outer).contains(at(inner));

  it('scrolls the cards and leaves the actions out of the scroller', () => {
    const { onConfirm } = mount({ pinActions: true, onCancel: () => undefined });
    expect([holds('cards', 'option-CASH'), holds('cards', 'confirm'), holds('cards', 'cancel')]).toEqual([true, false, false]);
    pick('CASH');
    fireEvent.click(at('confirm'));
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith({ legs: [{ tender: 'CASH' }], changeCents: 0 });
  });

  it('reads cancel before confirm', () => {
    mount({ pinActions: true, onCancel: () => undefined });
    expect(at('cancel').compareDocumentPosition(at('confirm')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('gives only pinned actions a padded bar of their own', () => {
    const bar = (): Element => screen.getByTestId('tender-split').lastElementChild as Element;
    const { again } = mount();
    expect(getComputedStyle(bar()).paddingTop).not.toBe('8px');
    again({ pinActions: true });
    expect(bar().contains(at('confirm'))).toBe(true);
    expect(getComputedStyle(bar()).paddingTop).toBe('8px');
  });

  it('has no scroller of its own when the actions follow the cards', () => {
    mount();
    expect(absent('cards')).toBe(true);
  });

  it('keeps the picks when the host pins the actions mid-question', async () => {
    const { again } = mount();
    pick('CASH');
    again({ pinActions: true });
    await waitFor(() => expect(amount('CASH').value).toBe('444,40'));
  });
});

describe('tenders priced apart, on native', () => {
  const PRICED = [{ ...CASH, priceCents: 8216 }, { ...CREDIT, priceCents: 8470 }, { ...PIX, priceCents: 7520 }];

  it('says each price and names the bill at the pick’s', () => {
    mount({ tenders: PRICED, totalCents: 8470 });
    expect([read('option-PIX-price'), read('option-CASH-price')]).toEqual(['R$ 75,20', 'R$ 82,16']);
    pick('PIX');
    expect(read('confirm')).toBe('Confirmar R$ 75,20');
  });

  it('prices each share pro rata', () => {
    mount({ tenders: PRICED, totalCents: 8470 });
    pick('PIX', 'CASH');
    expect([amount('PIX').value, amount('CASH').value]).toEqual(['37,60', '41,08']);
    expect([read('launched'), read('confirm')]).toEqual(['Lançado R$ 78,68', 'Confirmar R$ 78,68']);
  });

  it('draws no price for a tender without one', () => {
    mount({ tenders: [CASH, PIX], totalCents: 8470 });
    expect(absent('option-CASH-price')).toBe(true);
    pick('PIX');
    expect(read('confirm')).toBe('Confirmar R$ 84,70');
  });
});
