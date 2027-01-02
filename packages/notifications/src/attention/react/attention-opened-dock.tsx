/**
 * The opened attention dock: the button for the next thing to do, the quiet "+N" for the rest, the "−" that folds
 * it, and the others' list the "+N" opens. `AttentionHost` mounts it while the dock is open.
 */
import { useCallback, useRef, type JSX } from 'react';

import { worstSeverity, type AttentionEntry } from '../core';

import { AttentionButton, AttentionOthersButton } from './attention-button';
import { AttentionCollapseSpot, AttentionFoldedEmpty, type AttentionCollapsedMessages } from './attention-collapsible';
import { AttentionDock, type AttentionDockRest, type DockNode } from './attention-dock';
import { AttentionOthersList } from './attention-others-list';
import type { useDockSpot } from './use-dock-spot';
import { iconOf, minutesOf, type AttentionKindView, type AttentionViews } from './views';
import type { AttentionMessages } from './messages';

/** The button read aloud: the next thing, how long it has waited, how many more. */
function buttonLabel(
  messages: AttentionMessages,
  view: AttentionKindView,
  head: AttentionEntry,
  waited: string,
  others: number,
): string {
  const named = view.describe(head.item);
  return messages.button({
    title: named.spoken ?? named.title,
    what: named.what,
    waited,
    urgent: head.severity !== 'calm',
    others,
  });
}

/** The opened dock and the others' list it anchors. */
export function OpenedDock({
  entries,
  views,
  messages,
  words,
  dock,
  rest,
  bottom,
  zIndex,
  listAnchor,
  onList,
  listed,
  headInList,
  onCollapse,
  onOpen,
}: {
  readonly entries: readonly AttentionEntry[];
  readonly views: AttentionViews;
  readonly messages: AttentionMessages;
  readonly words: AttentionCollapsedMessages | undefined;
  readonly dock: ReturnType<typeof useDockSpot>;
  readonly rest: AttentionDockRest | undefined;
  readonly bottom: number | string | undefined;
  readonly zIndex: number;
  readonly listAnchor: DockNode | null;
  readonly onList: (anchor: DockNode | null) => void;
  readonly listed: readonly AttentionEntry[];
  readonly headInList: boolean;
  readonly onCollapse: () => void;
  readonly onOpen: (entry: AttentionEntry) => void;
}): JSX.Element {
  const mounted = useRef<DockNode | null>(null);
  const keep = useCallback((node: DockNode | null): void => {
    mounted.current = node;
  }, []);
  return (
    <>
      <AttentionDock
        dockRef={keep}
        position={dock.position}
        onMove={dock.onMove}
        // Only a dock that folds is placed off the page's controls: one that cannot fold stays where it was put.
        onClear={words === undefined ? undefined : dock.onMove}
        bottom={bottom}
        zIndex={zIndex}
        rest={rest}
      >
        <DockContents
          entries={entries}
          views={views}
          messages={messages}
          words={words}
          collapseBelow={dock.high}
          listOpen={listAnchor !== null}
          onCollapse={onCollapse}
          // The list hangs off the whole dock, so it never covers the button.
          onOthers={() => onList(mounted.current)}
          onOpen={onOpen}
          headInList={headInList}
        />
      </AttentionDock>
      <AttentionOthersList
        anchor={listAnchor}
        side={dock.side}
        entries={listed}
        views={views}
        messages={messages}
        onClose={() => onList(null)}
        onPick={onOpen}
      />
    </>
  );
}

/**
 * What the dock holds, from the inner edge outwards: the "+N", then the button,
 * with the folded mode's "−" over or under the button — under it in the
 * screen's top half, over it in the bottom half, so it never leaves the screen.
 * With nothing waiting there is no button: the "−" sits beside "nothing to see".
 */
function DockContents({
  entries,
  views,
  messages,
  words,
  collapseBelow,
  listOpen,
  onCollapse,
  onOthers,
  onOpen,
  headInList,
}: {
  readonly entries: readonly AttentionEntry[];
  readonly views: AttentionViews;
  readonly messages: AttentionMessages;
  readonly words: AttentionCollapsedMessages | undefined;
  readonly collapseBelow: boolean;
  readonly listOpen: boolean;
  readonly onCollapse: () => void;
  readonly onOthers: () => void;
  readonly onOpen: (entry: AttentionEntry) => void;
  readonly headInList: boolean;
}): JSX.Element {
  const [head, ...others] = entries;
  const othersSeverity = worstSeverity(others.map((entry) => entry.severity)) ?? 'calm';
  const button = head && (
    <HeadButton
      head={head}
      others={others.length}
      views={views}
      messages={messages}
      onOpen={headInList ? onOthers : () => onOpen(head)}
    />
  );
  return (
    <>
      {words !== undefined && head === undefined && (
        <AttentionFoldedEmpty words={words} onCollapse={onCollapse} />
      )}
      {others.length > 0 && (
        <AttentionOthersButton
          count={others.length}
          severity={othersSeverity}
          label={messages.others(others.length, othersSeverity)}
          expanded={listOpen}
          onClick={onOthers}
        />
      )}
      {words === undefined || button === undefined ? (
        button
      ) : (
        // Hidden while the list is open: the list hangs off the same side.
        <AttentionCollapseSpot label={words.collapse} below={collapseBelow} hidden={listOpen} onCollapse={onCollapse}>
          {button}
        </AttentionCollapseSpot>
      )}
    </>
  );
}

/** The round button for the next thing to do. */
function HeadButton({
  head,
  others,
  views,
  messages,
  onOpen,
}: {
  readonly head: AttentionEntry;
  readonly others: number;
  readonly views: AttentionViews;
  readonly messages: AttentionMessages;
  readonly onOpen: () => void;
}): JSX.Element {
  const headView = views[head.kind.id] as AttentionKindView;
  const waited = messages.waited(minutesOf(head.waitedMs), head.waitedMs);
  return (
    <AttentionButton
      entry={head}
      icon={iconOf(headView, head.item)}
      waited={waited}
      label={buttonLabel(messages, headView, head, waited, others)}
      onOpen={onOpen}
    />
  );
}
