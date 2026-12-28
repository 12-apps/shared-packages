// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Alert } from '@12-apps/ui/data-display/Alert';

import { EN_US_MARKETPLACE_WEB_COPY } from '../en-US';
import type { MarketplaceFactsWire, MarketplaceOrderRowsWire } from '../order-types';
import { host, ORDER_TEST_IDS as IDS } from './harness';

afterEach(cleanup);

const BASE: MarketplaceFactsWire = {
  provider: 'IFOOD',
  name: 'iFood',
  status: 'ACCEPTED',
  cancellation: null,
  cancellationReasonCode: null,
  confirmFailed: false,
  code: '7020',
  appUrl: 'https://portal.ifood.com.br/',
  reasons: [
    { code: '501', label: 'Problemas de sistema', itemUnavailable: false },
    { code: '503', label: 'Item indisponível', itemUnavailable: true },
  ],
  suggestedReason: '501',
};
const facts = (overrides: Partial<MarketplaceFactsWire> = {}): MarketplaceFactsWire => ({ ...BASE, ...overrides });

const drawRows = (rows: MarketplaceOrderRowsWire, copy?: Parameters<typeof host>[1]) => {
  const { Facts } = host(undefined, copy).web.order;
  return render(<Facts facts={facts(rows)} />);
};

/** Long enough to pass the narrowest screen, with no space to break at. */
const LONG = 'A1B2C3D4E5'.repeat(12);

describe('the fact rows', () => {
  it.each([
    ['cutlery asked', { needCutlery: true }, IDS.cutlery, 'Talheres: enviar'],
    ['cutlery declined', { needCutlery: false }, IDS.cutlery, 'Talheres: não enviar'],
    ['the locator', { locator: '87654321' }, IDS.locator, 'Localizador: 87654321'],
    ['the pickup code', { pickupCode: '4417' }, IDS.pickupCode, 'Código de retirada: 4417'],
  ] as [string, MarketplaceOrderRowsWire, string, string][])('draws %s as one row, and no other', (_name, rows, testId, text) => {
    const { container } = drawRows(rows);
    expect(screen.getByTestId(testId).textContent).toBe(text);
    expect(container.textContent).toBe(text);
  });

  it('draws the note under its heading, its lines as the buyer broke them', () => {
    drawRows({ note: '  Sem cebola\nTocar o interfone ' });
    const note = screen.getByRole('region', { name: 'Observação do cliente' });
    expect(note.getAttribute('data-testid')).toBe(IDS.note);
    expect(within(note).getByRole('heading', { level: 3 }).textContent).toBe('Observação do cliente');
    expect(screen.getByTestId(`${IDS.note}-text`).textContent).toBe('Sem cebola\nTocar o interfone');
    expect(getComputedStyle(note).whiteSpace).toBe('pre-line');
  });

  it.each([
    ['absent', {}],
    ['null', { note: null, needCutlery: null, locator: null, pickupCode: null }],
    ['blank', { note: ' \n ', locator: ' ', pickupCode: '' }],
  ] as [string, MarketplaceOrderRowsWire][])('draws nothing when every fact is %s', (_name, rows) => {
    expect(drawRows(rows).container.innerHTML).toBe('');
  });

  it('draws nothing for an order of no marketplace', () => {
    const { Facts } = host().web.order;
    expect(render(<Facts facts={null} />).container.innerHTML).toBe('');
  });

  it.each([
    ['the note', { note: LONG }, `${IDS.note}-text`],
    ['the locator', { locator: LONG }, IDS.locator],
    ['the pickup code', { pickupCode: LONG }, IDS.pickupCode],
  ] as [string, MarketplaceOrderRowsWire, string][])('wraps %s whole when it is long, never cut', (_name, rows, testId) => {
    drawRows(rows);
    const row = screen.getByTestId(testId);
    expect(row.textContent).toContain(LONG);
    expect(getComputedStyle(row).overflowWrap).toBe('anywhere');
    expect(getComputedStyle(row).textOverflow).not.toBe('ellipsis');
  });

  /** What a host that spreads the engine's order would send: the marketplace asks that no screen shows this code. */
  const withHandover = (rows: MarketplaceOrderRowsWire, display: boolean): MarketplaceOrderRowsWire =>
    Object.assign({}, rows, { handoverCode: { code: '9031', display } });

  it.each([[false], [true]])('never lets a hand-over code into the page, sent with display %s: no text, title, label or attribute', (display) => {
    drawRows(withHandover({ locator: '87654321' }, display));
    expect(screen.getByTestId(IDS.facts).textContent).toBe('Localizador: 87654321');
    expect(document.documentElement.outerHTML).not.toContain('9031');
  });

  it('draws nothing at all when a hand-over code is the only fact', () => {
    expect(drawRows(withHandover({}, false)).container.innerHTML).toBe('');
  });

  it('speaks en-US from the en-US pack', () => {
    const rows = { note: 'No onion', needCutlery: false, locator: '87654321', pickupCode: '4417' };
    expect(drawRows(rows, EN_US_MARKETPLACE_WEB_COPY).container.textContent).toBe(
      "Customer's noteNo onionCutlery: do not sendLocator: 87654321Pickup code: 4417",
    );
  });
});

describe('the notice', () => {
  it('names the marketplace and opens it in a new tab', () => {
    const { Notice } = host().web.order;
    render(<Notice facts={facts({ confirmFailed: true, name: '99Food', appUrl: 'https://99food.test/pedidos' })} />);
    expect(screen.getByTestId(IDS.notice).textContent).toContain('O 99Food não recebeu o aceite. Aceite no app do 99Food.');
    const open = screen.getByRole('link', { name: 'Abrir no 99Food' });
    expect(open.getAttribute('data-testid')).toBe(IDS.open);
    expect(open.getAttribute('href')).toBe('https://99food.test/pedidos');
    expect(open.getAttribute('target')).toBe('_blank');
    expect(open.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it.each([
    ['the acceptance arrived', { confirmFailed: false }],
    ['a cancel stands: the step says it', { confirmFailed: true, cancellation: 'FAILED' }],
  ] as [string, Partial<MarketplaceFactsWire>][])('is not drawn when %s', (_name, overrides) => {
    const { Notice } = host().web.order;
    expect(render(<Notice facts={facts(overrides)} />).container.innerHTML).toBe('');
  });

  it('is drawn in the colours of an error, not of an information', () => {
    const { Notice } = host().web.order;
    render(
      <>
        <Notice facts={facts({ confirmFailed: true })} />
        <Alert variant="danger" dataTestId="an-error" description="error" />
        <Alert variant="info" dataTestId="an-information" description="information" />
      </>,
    );
    const drawn = (testId: string) => {
      const { backgroundColor, borderColor, color } = getComputedStyle(screen.getByTestId(testId));
      return { backgroundColor, borderColor, color };
    };
    expect(drawn(IDS.notice)).toEqual(drawn('an-error'));
    expect(drawn(IDS.notice)).not.toEqual(drawn('an-information'));
  });

  it('floors the button at 40px, whatever height the theme of the host gives its size', () => {
    const { Notice } = host().web.order;
    render(<Notice facts={facts({ confirmFailed: true })} />);
    expect(getComputedStyle(screen.getByTestId(IDS.open)).minHeight).toMatch(/^max\(.+, 2\.5rem\)$/);
  });

  it('has no button without an address', () => {
    const { Notice } = host().web.order;
    render(<Notice facts={facts({ confirmFailed: true, appUrl: null })} />);
    expect(screen.getByTestId(IDS.notice)).toBeTruthy();
    expect(screen.queryAllByTestId(IDS.open)).toHaveLength(0);
  });
});

describe("the step's action", () => {
  const { stepAction } = host().web.order;
  const here = <button type="button">Cancelar só aqui</button>;

  it("offers the marketplace and the host's own cancel after a failure", () => {
    render(<>{stepAction(facts({ cancellation: 'FAILED' }), 'cancelOnMarketplace', here)}</>);
    expect(screen.getByTestId(IDS.open).textContent).toBe('Abrir no iFood');
    expect(screen.getByRole('button', { name: 'Cancelar só aqui' })).toBeTruthy();
  });

  it('offers only the marketplace on an order already cancelled here', () => {
    render(<>{stepAction(facts({ cancellation: 'FAILED' }), 'canceled', here)}</>);
    expect(screen.getByTestId(IDS.open)).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: 'Cancelar só aqui' })).toHaveLength(0);
  });

  it('offers nothing while the cancel waits, on another step, or on another order', () => {
    expect(stepAction(facts({ cancellation: 'REQUESTED' }), 'cancelOnMarketplace', here)).toBeUndefined();
    expect(stepAction(facts({ cancellation: 'FAILED' }), 'preparing', here)).toBeUndefined();
    expect(stepAction(null, 'canceled', here)).toBeUndefined();
  });
});

describe('the reason field', () => {
  it("lists the marketplace's own reasons and answers the picked code", () => {
    const { ReasonSelect } = host().web.order;
    const onChange = vi.fn();
    render(<ReasonSelect facts={facts()} value="501" onChange={onChange} />);
    expect(screen.getByTestId(IDS.reason).textContent).toContain('Problemas de sistema');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /Motivo no iFood/ }));
    fireEvent.click(screen.getByRole('option', { name: 'Item indisponível' }));
    expect(onChange).toHaveBeenCalledWith('503');
  });
});

describe('a list row', () => {
  it('takes the cancel and its stage, and nothing on any other order', () => {
    const { rowFacts } = host().web.order;
    const waiting = { state: 'WAITING', name: 'iFood' } as const;
    expect(rowFacts(waiting)).toEqual({ marketplaceCancel: waiting, fulfillmentLabel: 'Cancelando no iFood…' });
    expect(rowFacts(null)).toEqual({ marketplaceCancel: null });
  });
});
