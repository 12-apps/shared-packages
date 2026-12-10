/**
 * The attention button, mounted: it ranks what the host hands it, draws ONE
 * button for the next thing to do, a quiet "+N" for the rest, rings and buzzes
 * for news, and opens whatever the item's kind declares.
 *
 * The host composes it in one wiring file: the registry (`defineAttention`)
 * says how each kind is measured and ranked; the `views` say, per kind, its
 * glyph, how it is named, and what a tap opens — a sheet drawn here
 * (`renderSheet`), or anything else the host does itself (`onOpen`, e.g. a
 * navigation to the screen that already draws that sheet).
 *
 * It draws nothing while nothing waits — unless the host gives it the words of
 * the folded mode (`collapsed`, `./attention-collapsible`): then a half disc on
 * the screen's edge is always there — the reader can drag it along either
 * edge — and a tap opens the button where the tab is.
 */
import { useEffect, useMemo, useState, type JSX, type ReactNode } from 'react';

import {
  pulseOf,
  readAttention,
  worstSeverity,
  type AttentionEntry,
  type AttentionItem,
  type AttentionRegistry,
} from '../core';

import { useAttentionAlerts, type AttentionSounds } from './alerts';
import { AttentionTab, useCollapse, type AttentionCollapsedMessages } from './attention-collapsible';
import { type AttentionDockRest } from './attention-dock';
import { OpenedDock } from './attention-opened-dock';
import { useDockSpot } from './use-dock-spot';
import { actionsOf, type AttentionViews } from './views';
import type { AttentionMessages } from './messages';
import {
  useAttentionPreferences,
  type AttentionDockPosition,
  type AttentionPreferencesStore,
} from './preferences';

export interface AttentionHostProps {
  readonly registry: AttentionRegistry;
  readonly views: AttentionViews;
  readonly items: readonly AttentionItem[];
  /** The clock, in epoch ms — the host's tick, so every screen agrees on "now". */
  readonly now: number;
  readonly can?: (permission: string) => boolean;
  readonly messages: AttentionMessages;
  readonly preferences: AttentionPreferencesStore;
  readonly sounds?: AttentionSounds;
  /** The resting spot's distance from the foot of the screen (a CSS length). */
  readonly bottom?: string;
  readonly zIndex?: number;
  /** Where the dock rests until the reader moves it (`./attention-dock`). */
  readonly rest?: AttentionDockRest;
  /**
   * False while the host is still loading what waits. Readings taken then only
   * set the baseline, so what was already waiting when the page opened never
   * rings. Defaults to true.
   */
  readonly ready?: boolean;
  /**
   * The words of the folded mode. Given, the button rests folded into a half disc on
   * the right edge, halfway down, at every width — always drawn, even with
   * nothing waiting — and a tap opens it (`./attention-collapsible`). A drag
   * of the tab moves it, and the device remembers where. Omitted, nothing
   * changes.
   */
  readonly collapsed?: AttentionCollapsedMessages;
}


/**
 * What a tap opens: the kind's own `onOpen`, or its sheet drawn here. The
 * sheet stays only while its item is still waiting — done is done.
 */
function useOpenEntry(
  entries: readonly AttentionEntry[],
  views: AttentionViews,
  beforeOpen: () => void,
): {
  readonly open: (entry: AttentionEntry) => void;
  readonly sheet: ReactNode;
} {
  const [openId, setOpenId] = useState<string | null>(null);
  const stillWaiting = openId !== null && entries.some((entry) => entry.item.id === openId);
  // Done is done: forget the open item when it leaves, or an item that came
  // back later under the same id would reopen its sheet unasked.
  useEffect(() => {
    if (openId !== null && !stillWaiting) setOpenId(null);
  }, [openId, stillWaiting]);
  const open = (entry: AttentionEntry): void => {
    beforeOpen();
    const view = views[entry.kind.id];
    if (view?.onOpen !== undefined) {
      view.onOpen(entry.item);
      return;
    }
    setOpenId(entry.item.id);
  };
  const openEntry = openId === null ? undefined : entries.find((entry) => entry.item.id === openId);
  const sheet =
    openEntry === undefined
      ? null
      : (views[openEntry.kind.id]?.renderSheet?.({
          item: openEntry.item,
          close: () => setOpenId(null),
        }) ?? null);
  return { open, sheet };
}

/** What waits, ranked — less the kinds this host has no view for, which it cannot draw or open. */
function useEntries(
  registry: AttentionRegistry,
  views: AttentionViews,
  items: readonly AttentionItem[],
  now: number,
  can: ((permission: string) => boolean) | undefined,
): readonly AttentionEntry[] {
  const reading = useMemo(() => readAttention(registry, items, { now, can }), [registry, items, now, can]);
  return useMemo(() => reading.entries.filter((entry) => views[entry.kind.id] !== undefined), [reading, views]);
}

/**
 * The element the others' list hangs off. Dropped once nothing else waits, or
 * once the button folds — or the next arrival would reopen the list unasked.
 */
function useListAnchor(
  hasOthers: boolean,
  shown: boolean,
): readonly [HTMLElement | null, (anchor: HTMLElement | null) => void] {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!hasOthers || !shown) setAnchor(null);
  }, [hasOthers, shown]);
  return [anchor, setAnchor];
}

const noop = (): void => undefined;

/**
 * What the list holds. A head whose kind draws row actions joins it: the dock
 * button is one target and cannot hold controls (`AttentionKindView.renderActions`).
 */
function listedEntries(
  entries: readonly AttentionEntry[],
  views: AttentionViews,
): { readonly headInList: boolean; readonly listed: readonly AttentionEntry[] } {
  const head = entries[0];
  const headInList = head !== undefined && actionsOf(views[head.kind.id], head.item, noop) !== null;
  return { headInList, listed: headInList ? entries : entries.slice(1) };
}

export function AttentionHost({
  registry,
  views,
  items,
  now,
  can,
  messages,
  preferences: store,
  sounds,
  bottom,
  zIndex = 1200,
  rest,
  ready = true,
  collapsed,
}: AttentionHostProps): JSX.Element | null {
  const preferences = useAttentionPreferences(store);
  const entries = useEntries(registry, views, items, now, can);
  // News rings and buzzes whether the button is folded or not.
  useAttentionAlerts(entries, preferences, sounds, ready);
  const fold = useCollapse(entries.length);
  const { headInList, listed } = listedEntries(entries, views);
  const [listAnchor, setListAnchor] = useListAnchor(listed.length > 0, collapsed === undefined || fold.open);
  const { open, sheet } = useOpenEntry(entries, views, () => setListAnchor(null));
  const dock = useDockSpot(store, preferences, collapsed !== undefined);

  if (entries.length === 0 && collapsed === undefined) return sheet === null ? null : <>{sheet}</>;
  const folded = collapsed !== undefined && !fold.open;
  return (
    <>
      {folded ? (
        <FoldedTab
          entries={entries}
          words={collapsed}
          zIndex={zIndex}
          spot={dock.tab}
          bottom={bottom}
          onMove={dock.onMoveTab}
          onExpand={() => {
            dock.reset();
            fold.expand();
          }}
        />
      ) : (
        <OpenedDock
          entries={entries}
          views={views}
          messages={messages}
          words={collapsed}
          dock={dock}
          rest={rest ?? dock.rest}
          bottom={bottom}
          zIndex={zIndex}
          listAnchor={listAnchor}
          onList={setListAnchor}
          listed={listed}
          headInList={headInList}
          onCollapse={fold.collapse}
          onOpen={open}
        />
      )}
      {/* One place, folded or not: folding never remounts an open sheet. */}
      {sheet}
    </>
  );
}

/** The folded button: the tab, with the count and the worst of what waits. */
function FoldedTab({
  entries,
  words,
  zIndex,
  spot,
  bottom,
  onMove,
  onExpand,
}: {
  readonly entries: readonly AttentionEntry[];
  readonly words: AttentionCollapsedMessages;
  readonly zIndex: number;
  readonly spot: AttentionDockPosition;
  readonly bottom: string | undefined;
  readonly onMove: (spot: AttentionDockPosition) => void;
  readonly onExpand: () => void;
}): JSX.Element {
  const worst = worstSeverity(entries.map((entry) => entry.severity));
  const head = entries[0];
  return (
    <AttentionTab
      count={entries.length}
      worst={worst}
      pulse={head === undefined ? 'still' : pulseOf(head)}
      label={words.tab(entries.length, worst)}
      zIndex={zIndex}
      spot={spot}
      bottom={bottom}
      onMove={onMove}
      onExpand={onExpand}
    />
  );
}

/**
 * What the dock holds, from the inner edge outwards: the "+N", then the button,
 * with the folded mode's "−" over or under the button — under it in the
 * screen's top half, over it in the bottom half, so it never leaves the screen.
 * With nothing waiting there is no button: the "−" sits beside "nothing to see".
 */
