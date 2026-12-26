import { useEffect, useMemo, useRef, useState } from 'react';

import { readTenderSplit, withPicked, withTyped, withoutPicked, type TenderPick, type TenderSplitState } from './math';
import { moneyFormats, pricedCents, priceLookup, type MoneyFormats, type TenderOption, type TenderSplitProps } from './tender-split.base';

/** One card as it is drawn now: a choice nobody picked, or a picked tender and its amount. */
type TenderCardState<T extends string> = {
  readonly tender: TenderOption<T>;
  /** The card that just changed keeps the focus: the amount picked, or the choice removed. */
  readonly autoFocus: boolean;
} & (
  | { readonly picked: false; readonly price: string | null; readonly onPick: () => void }
  | {
      readonly picked: true;
      readonly value: string;
      readonly shared: boolean;
      readonly onType: (typed: string) => void;
      readonly onRemove: () => void;
    }
);

/**
 * Runs `act` once, at the mount: the host's initial pick, made as a tap makes
 * it, so what it passes later picks nothing. A ref, so a second run of the
 * effect (StrictMode) does nothing more. Picks the host already holds then are
 * the panel brought back as it was, even one whose tender left the list: the
 * initial pick leaves them alone.
 */
function useAtMount(act: () => void): void {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    act();
  }, []);
}

/** The panel's one state, for both builds: what is picked, what it comes to, and what each card shows. */
export function useTenderSplit<T extends string>({
  tenders,
  totalCents,
  locale,
  currency,
  picks: held,
  onPicks,
  initialPick,
}: Pick<TenderSplitProps<T>, 'tenders' | 'totalCents' | 'locale' | 'currency' | 'picks' | 'onPicks' | 'initialPick'>): {
  state: TenderSplitState<T>;
  money: MoneyFormats;
  cards: TenderCardState<T>[];
  /** The initial pick asked for the confirm: it takes the focus if the pick opened it. */
  focusConfirm: boolean;
  /** The confirm took the focus. */
  onConfirmFocused: () => void;
} {
  const [own, setOwn] = useState<TenderPick<T>[]>([]);
  const picks = held ?? own;
  // The tender just picked or removed HERE: its amount, or its choice, takes
  // the focus, so a keyboard never falls to the top of the dialog. A card takes
  // it as it mounts, so the tap is forgotten right after: the same tender put
  // back or taken out later by the host takes none.
  const [changed, setChanged] = useState<T | null>(null);
  useEffect(() => {
    if (changed !== null) setChanged(null);
  }, [changed]);
  const change = (edit: (current: readonly TenderPick<T>[]) => TenderPick<T>[]): void => {
    if (held === undefined) setOwn(edit);
    onPicks?.(edit(picks));
  };
  const [focusConfirm, setFocusConfirm] = useState(false);
  useAtMount(() => {
    if (picks.length > 0 || initialPick === undefined || !tenders.some((tender) => tender.id === initialPick.tender)) return;
    if (initialPick.focus === 'confirm') setFocusConfirm(true);
    else setChanged(initialPick.tender);
    change((current) => withPicked(current, initialPick.tender));
  });
  const money = useMemo(() => moneyFormats(locale, currency), [locale, currency]);
  const changing = useMemo(
    () => new Set(tenders.filter((tender) => tender.givesChange).map((t) => t.id)),
    [tenders],
  );
  const priceOf = useMemo(() => priceLookup(tenders), [tenders]);
  // A pick the host no longer offers (its list refetched mid-question) is not
  // on screen, so it is not sent either.
  const offered = picks.filter((pick) => tenders.some((tender) => tender.id === pick.tender));
  const state = readTenderSplit(offered, totalCents, (tender) => changing.has(tender), priceOf);
  const cards = tenders.map((tender): TenderCardState<T> => {
    const { id } = tender;
    const pick = offered.find((candidate) => candidate.tender === id);
    if (pick === undefined) {
      const price = pricedCents(tender);
      return {
        tender,
        picked: false,
        autoFocus: id === changed,
        price: price === null ? null : money.full(price),
        onPick: () => {
          setChanged(id);
          change((current) => withPicked(current, id));
        },
      };
    }
    const shown = money.amount(state.amounts.get(id) ?? 0);
    return {
      tender,
      picked: true,
      autoFocus: id === changed,
      value: pick.typed ?? shown,
      shared: pick.typed === null,
      onType: (typed) => change((current) => withTyped(current, id, typed, shown)),
      onRemove: () => {
        setChanged(id);
        change((current) => withoutPicked(current, id));
      },
    };
  });
  return { state, money, cards, focusConfirm, onConfirmFocused: () => setFocusConfirm(false) };
}
