// @vitest-environment jsdom
import { Radio } from '@mui/material';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_TENDER_SPLIT_COPY } from '../pt-BR';
import { TenderSplit } from '../tender-split';
import type { TenderOption } from '../tender-card';

/**
 * The panel an operator answers "how was it paid?" on: what the bar and the
 * confirm say, and what reaches the host when it is pressed.
 */
type Tender = 'CASH' | 'CREDIT' | 'DEBIT';

const TENDERS: TenderOption<Tender>[] = [
  { id: 'CASH', label: 'Dinheiro', icon: null, givesChange: true },
  { id: 'CREDIT', label: 'Cartão de crédito', icon: null, givesChange: false },
  { id: 'DEBIT', label: 'Cartão de débito', icon: null, givesChange: false },
];

function renderSplit(onCancel?: () => void, pinActions?: boolean) {
  const onConfirm = vi.fn();
  render(
    <TenderSplit
      tenders={TENDERS}
      totalCents={44440}
      copy={PT_BR_TENDER_SPLIT_COPY}
      locale="pt-BR"
      currency="BRL"
      onConfirm={onConfirm}
      onCancel={onCancel}
      pinActions={pinActions}
    />,
  );
  return onConfirm;
}

const amountOf = (tender: Tender): HTMLInputElement =>
  screen.getByTestId(`tender-split-picked-${tender}-amount`);
const confirm = (): HTMLElement => screen.getByTestId('tender-split-confirm');
/** Intl puts a no-break space after "R$"; compare on plain spaces. */
const text = (element: HTMLElement): string => (element.textContent ?? '').replace(/\s/gu, ' ');

afterEach(cleanup);

describe('TenderSplit', () => {
  it('asks for a tender before anything can be confirmed', () => {
    renderSplit();
    expect((confirm() as HTMLButtonElement).disabled).toBe(true);
    expect(text(confirm())).toBe('Escolha a forma');
    expect(text(screen.getByTestId('tender-split-rest'))).toBe('Falta R$ 444,40');
  });

  it('gives one tapped tender the whole bill and confirms it as the rest', () => {
    const onConfirm = renderSplit();
    fireEvent.click(screen.getByTestId('tender-split-option-CASH'));

    expect(amountOf('CASH').value).toBe('444,40');
    expect(text(screen.getByTestId('tender-split-rest'))).toBe('Fechou');
    fireEvent.click(confirm());
    expect(onConfirm).toHaveBeenCalledWith({ legs: [{ tender: 'CASH' }], changeCents: 0 });
  });

  it('splits equally as tenders are tapped', () => {
    renderSplit();
    fireEvent.click(screen.getByTestId('tender-split-option-CASH'));
    fireEvent.click(screen.getByTestId('tender-split-option-CREDIT'));
    fireEvent.click(screen.getByTestId('tender-split-option-DEBIT'));

    expect([amountOf('CASH'), amountOf('CREDIT'), amountOf('DEBIT')].map((i) => i.value)).toEqual([
      '148,13',
      '148,13',
      '148,14',
    ]);
  });

  it('keeps a typed amount and shares the rest among the tapped ones', () => {
    const onConfirm = renderSplit();
    fireEvent.click(screen.getByTestId('tender-split-option-CASH'));
    fireEvent.click(screen.getByTestId('tender-split-option-CREDIT'));
    fireEvent.change(amountOf('CASH'), { target: { value: '200' } });

    expect(amountOf('CREDIT').value).toBe('244,40');
    fireEvent.click(confirm());
    expect(onConfirm).toHaveBeenCalledWith({
      legs: [{ tender: 'CASH', amountCents: 20000 }, { tender: 'CREDIT' }],
      changeCents: 0,
    });
  });

  it('names what is missing on the confirm instead of only disabling it', () => {
    renderSplit();
    fireEvent.click(screen.getByTestId('tender-split-option-CREDIT'));
    fireEvent.change(amountOf('CREDIT'), { target: { value: '400' } });

    expect((confirm() as HTMLButtonElement).disabled).toBe(true);
    expect(text(confirm())).toBe('Falta R$ 44,40');
  });

  it('shows the change when cash received passes the bill', () => {
    const onConfirm = renderSplit();
    fireEvent.click(screen.getByTestId('tender-split-option-CASH'));
    fireEvent.change(amountOf('CASH'), { target: { value: '500' } });

    expect(text(screen.getByTestId('tender-split-change'))).toContain('R$ 55,60');
    fireEvent.click(confirm());
    expect(onConfirm).toHaveBeenCalledWith({
      legs: [{ tender: 'CASH', amountCents: 44440 }],
      changeCents: 5560,
    });
  });

  it('frees a typed amount only when its card is removed', () => {
    renderSplit();
    fireEvent.click(screen.getByTestId('tender-split-option-CASH'));
    fireEvent.click(screen.getByTestId('tender-split-option-CREDIT'));
    fireEvent.change(amountOf('CASH'), { target: { value: '200' } });
    fireEvent.click(screen.getByTestId('tender-split-picked-CASH-remove'));

    expect(amountOf('CREDIT').value).toBe('444,40');
    fireEvent.click(screen.getByTestId('tender-split-option-CASH'));
    expect(amountOf('CASH').value).toBe('222,20');
  });

  it('focuses the amount of the card just picked', async () => {
    renderSplit();
    fireEvent.click(screen.getByTestId('tender-split-option-CASH'));
    await waitFor(() => expect(document.activeElement).toBe(amountOf('CASH')));
  });

  // jsdom moves no focus from a click on a `label`: the played stories tap it in a browser.
  it('labels the amount with the hint under it, and names the field alone', () => {
    renderSplit();
    fireEvent.click(screen.getByTestId('tender-split-option-CASH'));
    expect([...(amountOf('CASH').labels ?? [])]).toEqual([screen.getByText('dividido').closest('label')]);
    expect(screen.getByRole('textbox', { name: PT_BR_TENDER_SPLIT_COPY.amountLabel('Dinheiro') })).toBe(amountOf('CASH'));
  });

  it('keeps what is typed, and types on, after a tap beside the amount', async () => {
    const user = userEvent.setup();
    renderSplit();
    await user.click(screen.getByTestId('tender-split-option-CASH'));
    const target = amountOf('CASH').closest('label') as HTMLElement;
    await user.clear(amountOf('CASH'));
    await user.keyboard('123');
    await user.click(target);
    await user.keyboard('4');
    expect(amountOf('CASH').value).toBe('1234');
    act(() => amountOf('CASH').blur());
    await user.click(target);
    await user.keyboard('5');
    expect(amountOf('CASH').value).toBe('5');
    // A press on the field itself stays the browser's: it places the caret and drags a selection.
    expect(fireEvent.mouseDown(amountOf('CASH'))).toBe(true);
  });

  // jsdom lays nothing out: the box's height and its double tap are what these styles make in a browser.
  it("takes the card's bottom padding into the amount's target, with no text a double tap can select", () => {
    renderSplit();
    fireEvent.click(screen.getByTestId('tender-split-option-CASH'));
    const card = getComputedStyle(screen.getByTestId('tender-split-picked-CASH'));
    const target = getComputedStyle(amountOf('CASH').closest('label') as HTMLElement);
    expect(card.paddingBottom).toBe('12px');
    expect([target.paddingBottom, target.marginBottom, target.flexGrow]).toEqual(['12px', '-12px', '1']);
    expect(target.getPropertyValue('user-select')).toBe('none');
  });

  it('gives the focus back to the choice of a card just removed', async () => {
    renderSplit();
    fireEvent.click(screen.getByTestId('tender-split-option-CASH'));
    fireEvent.click(screen.getByTestId('tender-split-picked-CASH-remove'));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId('tender-split-option-CASH')),
    );
  });

  it('drops the share still in front of the first keystroke when focus did not select it', () => {
    renderSplit();
    fireEvent.click(screen.getByTestId('tender-split-option-CASH'));
    fireEvent.click(screen.getByTestId('tender-split-option-CREDIT'));
    // What a browser that ignored select() leaves: "222,20" + "5".
    fireEvent.change(amountOf('CASH'), { target: { value: '222,205' } });

    expect(amountOf('CASH').value).toBe('5');
    expect(amountOf('CREDIT').value).toBe('439,40');
  });

  it('renders a cancel only for a host that handles it', () => {
    const onCancel = vi.fn();
    renderSplit(onCancel);
    fireEvent.click(screen.getByTestId('tender-split-cancel'));
    expect(onCancel).toHaveBeenCalledOnce();
  });
});

/** The rules emotion wrote for an element's own classes, container queries included. */
function declaredFor(element: Element): string {
  const own = [...element.classList].map((name) => `.${name}`);
  return [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .map((rule) => rule.cssText)
    .filter((css) => own.some((name) => css.includes(name)))
    .join('\n')
    .replace(/\s+/gu, ' ');
}
const root = (): HTMLElement => screen.getByTestId('tender-split');
const cancel = (): HTMLElement => screen.getByTestId('tender-split-cancel');

describe('TenderSplit pinActions', () => {
  it('leaves the actions in the flow by default, the row itself the last child', () => {
    renderSplit(vi.fn());
    const row = confirm().parentElement!;
    expect(root().lastElementChild).toBe(row);
    expect([...row.children]).toEqual([cancel(), confirm()]);
    const css = declaredFor(row);
    expect(css).toContain('display: flex');
    expect(css).toContain('justify-content: space-between');
    expect(css).not.toMatch(/sticky|container|column-reverse|background/u);
  });

  it('draws the same markup for false as for a host that does not pass it', () => {
    renderSplit(vi.fn());
    const absent = root().outerHTML;
    cleanup();
    renderSplit(vi.fn(), false);
    expect(root().outerHTML).toBe(absent);
  });

  it('sticks the last child to the foot of the scroller, on the paper colour', () => {
    renderSplit(vi.fn(), true);
    const foot = root().lastElementChild!;
    expect(foot).toBe(confirm().parentElement!.parentElement);
    const css = declaredFor(foot);
    expect(css).toContain('position: sticky');
    expect(css).toContain('bottom: 0');
    expect(css).toContain('background-color: #fff');
    expect(css).toMatch(/container: tender-actions ?\/ ?inline-size/u);
  });

  it('stacks above a control the host scrolls under it, whose hidden input would take the tap', () => {
    renderSplit(vi.fn(), true);
    render(<Radio slotProps={{ input: { 'aria-label': 'under the foot' } }} />);
    const under = Number(getComputedStyle(screen.getByRole('radio')).zIndex);
    expect(under).toBeGreaterThan(0);
    expect(Number(getComputedStyle(root().lastElementChild!).zIndex)).toBeGreaterThan(under);
  });

  it('stacks the confirm on top under 400px of foot and keeps the DOM order', () => {
    renderSplit(vi.fn(), true);
    const row = confirm().parentElement!;
    expect([...row.children]).toEqual([cancel(), confirm()]);
    const css = declaredFor(row);
    expect(css).toMatch(/@container tender-actions \(max-width: 399\.98px\)/u);
    expect(css).toContain('flex-direction: column-reverse');
    expect(css).toContain('align-items: stretch');
  });

  it('pins the confirm alone when the host handles no cancel, and still answers', () => {
    const onConfirm = renderSplit(undefined, true);
    expect([...confirm().parentElement!.children]).toEqual([confirm()]);
    expect(declaredFor(confirm().parentElement!)).toContain('justify-content: flex-end');
    fireEvent.click(screen.getByTestId('tender-split-option-CASH'));
    fireEvent.click(confirm());
    expect(onConfirm).toHaveBeenCalledWith({ legs: [{ tender: 'CASH' }], changeCents: 0 });
  });
});
