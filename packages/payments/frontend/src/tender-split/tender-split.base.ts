import type { ReactNode } from 'react';

import type { TenderSplitCopy } from './copy';
import type { TenderPick, TenderSplitAnswer, TenderSplitState } from './math';

/**
 * What the web panel and the native one share: the contract a host writes
 * against, and every word and figure they say. No MUI, no `@12-apps/ui` and no
 * react-native here, so both builds load this one copy.
 */

/**
 * One tender the host takes in person.
 *
 * `label` and `icon` are the host's own words and glyph: which tenders a store
 * takes and what it calls them is its catalogue, never this package's.
 * `givesChange` marks the tender that may be typed above the bill, the excess
 * being change handed back — cash, in every host so far.
 */
export interface TenderOption<T extends string> {
  readonly id: T;
  readonly label: string;
  /** The glyph on the card; `null` for a host that draws none. */
  readonly icon: ReactNode;
  readonly givesChange: boolean;
  /**
   * What the WHOLE bill costs paid in this tender, in whole cents, when the
   * host prices tenders apart (FUT-4416: a discount for Pix or cash). The card
   * says it, and a split prices each tender's share at it, pro rata. Absent
   * (or not a positive whole number) ⇒ the bill's own total, as before.
   */
  readonly priceCents?: number;
}

export interface TenderSplitProps<T extends string> {
  readonly tenders: readonly TenderOption<T>[];
  /**
   * The bill, in whole cents of `currency` — its FULL price when tenders
   * carry their own (`TenderOption.priceCents`): each share is then priced
   * pro rata, and the bar and the confirm name the bill at the picks' prices.
   */
  readonly totalCents: number;
  readonly copy: TenderSplitCopy;
  /** BCP 47 tag every amount is formatted in, e.g. `pt-BR`. */
  readonly locale: string;
  /** ISO 4217 code, e.g. `BRL`. */
  readonly currency: string;
  readonly onConfirm: (answer: TenderSplitAnswer<T>) => void;
  /** Omit to render no cancel control. */
  readonly onCancel?: () => void;
  /**
   * Keep cancel and confirm in view while the panel scrolls: they stick to the
   * foot of the nearest scroller, on the paper colour, and in a panel under
   * 400px wide each takes a full row, the confirm on top. Tab order does not
   * change, and a control reached by Tab is scrolled clear of the actions. Off
   * by default: the actions follow the cards.
   *
   * On native there is no sticking to a scroller of the host's: the cards
   * scroll inside the panel and the actions sit under them, so give the panel
   * a height it can fill (a sheet's body), and no scroller around it.
   */
  readonly pinActions?: boolean;
  /**
   * What the panel sits on; it only matters with `pinActions`, whose foot
   * covers what scrolls under it. `'raised'`: a raised Paper that keeps its
   * dark lift, as a dialog or a sheet does, and the foot wears that lift too.
   * Not for a Paper whose lift is turned off, an outlined one, nor a glass or
   * gradient surface. `'flat'`, the default: the paper colour alone.
   *
   * Native draws both the same: its dialog and sheet have no lift and paint
   * `palette.background.paper`, which the pinned foot paints too.
   */
  readonly surface?: 'flat' | 'raised';
  /**
   * What is picked and typed, when the host holds it: the panel draws exactly
   * these, so the host can put an amount back, or unmount the panel and bring
   * it back as it was. Keep it current from `onPicks`, starting at `[]`, and set
   * it in that same call: a card that comes back later takes no focus. Nor does
   * a pick the host puts there itself. Omit it and the panel keeps its own.
   */
  readonly picks?: readonly TenderPick<T>[];
  /**
   * The picks after each tap, removal and keystroke, with or without `picks`.
   * `readTenderSplit` reads them as the panel does when it gets only the picks
   * whose tender is still in `tenders` (the panel leaves the others out) and,
   * when a tender has its own `priceCents`, that price as `priceOf`.
   */
  readonly onPicks?: (picks: TenderPick<T>[]) => void;
  /**
   * Something of the host's own drawn in the panel, just above the actions:
   * a question the answer needs before the confirm. It scrolls with the cards,
   * never in the pinned foot, and comes before the actions in tab order.
   */
  readonly beforeActions?: ReactNode;
  /**
   * The card's inner width, in px (without its padding and border), under
   * which the glyph goes over the name. 120 when omitted; a host with longer
   * names raises it.
   */
  readonly headingStacksBelow?: number;
  /**
   * A tender picked as the panel mounts, the way one tap picks it: it takes
   * the bill, and `onPicks` reports it, once. A tender not in `tenders` picks
   * nothing. Read at the mount only.
   *
   * When the host holds `picks` and they are not empty at the mount, nothing
   * is picked or reported and no focus moves: the panel comes back as it was.
   * That counts every pick held, also one whose tender is not in `tenders` and
   * so is not drawn. A host that mounts it again with `[]` gets the pick again.
   */
  readonly initialPick?: InitialTenderPick<T>;
  /** Prefix of every test id — `<id>-option-<tender>`, `<id>-confirm`, … */
  readonly dataTestId?: string;
}

export interface InitialTenderPick<T extends string> {
  readonly tender: T;
  /**
   * Where the focus goes after the pick: the card's `amount`, as after a tap
   * (the default), or the `confirm`, so a phone opens no keyboard over a
   * question already answered.
   */
  readonly focus?: 'amount' | 'confirm';
}

/** The card's inner width under which the glyph goes over the name, when the host names none. */
export const HEADING_STACKS_BELOW = 120;

/** A tender's usable price — a positive whole number of cents — or `null`. */
export function pricedCents<T extends string>(tender: TenderOption<T>): number | null {
  const cents = tender.priceCents;
  return cents !== undefined && Number.isInteger(cents) && cents > 0 ? cents : null;
}

/**
 * The tenders' prices for the arithmetic (FUT-4416) — `undefined` when no
 * tender carries one, so an unpriced split answers in its old shape.
 */
export function priceLookup<T extends string>(tenders: readonly TenderOption<T>[]): ((tender: T) => number) | undefined {
  if (!tenders.some((tender) => pricedCents(tender) !== null)) return undefined;
  const prices = new Map(tenders.map((tender) => [tender.id, pricedCents(tender) ?? Number.NaN]));
  return (tender: T) => prices.get(tender) ?? Number.NaN;
}

export interface MoneyFormats {
  /** An amount with its currency sign — "R$ 82,00". */
  full: (cents: number) => string;
  /** An amount as it sits in a field — "82,00". */
  amount: (cents: number) => string;
  /** The currency sign alone — "R$". */
  sign: string;
}

/** The spaces and right-to-left marks a locale writes between a sign and its number. */
const AROUND_SIGN = /^[\s\u200e\u200f\u061c]+|[\s\u200e\u200f\u061c]+$/gu;

/**
 * The sign `full` draws: a formatted zero without its digits. Read from
 * `format`, because Hermes on iOS aborts on `formatToParts`.
 */
function currencySign(full: Intl.NumberFormat, locale: string, currency: string): string {
  const zero = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(0);
  const text = full.format(0);
  const first = text.indexOf(zero);
  if (first === -1) return currency;
  const around = text.slice(0, first) + text.slice(text.lastIndexOf(zero) + zero.length);
  return around.replace(AROUND_SIGN, '') || currency;
}

export function moneyFormats(locale: string, currency: string): MoneyFormats {
  const full = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const amount = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return {
    full: (cents) => full.format(cents / 100),
    amount: (cents) => amount.format(cents / 100),
    sign: currencySign(full, locale, currency),
  };
}

/** What the confirm says: the figure, or why it cannot be pressed. */
export function confirmText<T extends string>(
  state: TenderSplitState<T>,
  totalCents: number,
  copy: TenderSplitCopy,
  money: MoneyFormats,
): string {
  switch (state.outcome) {
    case 'EMPTY':
      return copy.pickFirst;
    case 'INVALID':
      return copy.invalid;
    case 'SHORT':
      return copy.missing(money.full(state.restCents));
    case 'OVER':
      return copy.over(money.full(-state.restCents));
    case 'READY':
      return copy.confirm(money.full(totalCents));
  }
}

/** How much of the bill is recorded, 0 to 100, for the bar. */
export function launchedPercent<T extends string>({ dueCents, launchedCents }: TenderSplitState<T>): number {
  return dueCents > 0 ? Math.min(100, (launchedCents / dueCents) * 100) : 0;
}
