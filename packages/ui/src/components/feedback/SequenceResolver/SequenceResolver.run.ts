import type * as React from 'react';
import { useEffect, useRef, useState } from 'react';

import { canReturn, currentOf, jumpTargetOf, positionOf, progressOf, summaryOf, type RunState } from './sequence-model';
import type {
  SequenceItem,
  SequenceOverviewCategory,
  SequenceResolverBaseProps,
  SequenceStepApiBase,
} from './SequenceResolver.base';
import type { SequenceRun } from './useSequenceRun';

/*
 * The resolver's screens, worked out the same way on every renderer: which
 * header, which body, when the run ends and what the exit plays over. Nothing
 * here draws; `T` is the node the overview's title is (a DOM heading on the
 * web, a React Native text on native).
 */

/** What the run reads of the resolver's props: everything but `renderStep`, whose api is the renderer's. */
export type SequenceRunProps<I extends SequenceItem, R> = Omit<
  SequenceResolverBaseProps<I, R, SequenceStepApiBase<R>>,
  'renderStep'
>;

/** What the header's label says on the screen showing. */
function headerLabelOf<I extends SequenceItem, R>(
  props: SequenceRunProps<I, R>,
  run: RunState<I, R>,
  current: I | undefined,
): string {
  const { labels } = props;
  if (props.intro) return labels.introStep;
  if (!current) return labels.doneStep;
  return labels.step(positionOf(run), summaryOf(run).total, current);
}

/** The header's back button, once a previous step exists and the host allows it. */
function backOf<I extends SequenceItem, R>(props: SequenceRunProps<I, R>, state: SequenceRun<I, R>) {
  const { intro, labels, canGoBack = true } = props;
  if (intro || !canGoBack || !canReturn(state.run)) return undefined;
  return { label: labels.back, accessible: labels.backAccessible, onClick: state.back, disabled: state.busy };
}

export interface OverviewState<T> {
  /** The overview is on screen instead of the step. */
  shown: boolean;
  /** The header's "Ver todos (N)", while there is a step and more than one problem. */
  button?: { label: string; onClick: () => void; disabled: boolean };
  canPick: (category: SequenceOverviewCategory) => boolean;
  pick: (category: SequenceOverviewCategory) => void;
  hide: () => void;
  /** The overview's title (in the header row): focus goes to it when it opens. */
  titleRef: React.RefObject<T | null>;
}

/**
 * "Ver todos" inside the run: whether it shows, its header button, and its
 * picks. Opening it changes nothing in the run; a pick jumps; "continue"
 * returns to the step it left. Every opening of the resolver starts closed.
 */
export function useOverview<I extends SequenceItem, R, T>(
  props: SequenceRunProps<I, R>,
  state: SequenceRun<I, R>,
  current: I | undefined,
  open: boolean,
): OverviewState<T> {
  const [shown, setShown] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  const titleRef = useRef<T | null>(null);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (shown) setShown(false);
  }
  const { overview } = props;
  const total = summaryOf(state.run).total;
  const available = Boolean(overview && current && total > 1);
  const hide = (): void => setShown(false);
  return {
    shown: shown && available,
    button:
      available && overview
        ? { label: overview.label(total), onClick: () => setShown(true), disabled: state.busy }
        : undefined,
    canPick: (category) => jumpTargetOf(state.run, category.keys) !== undefined,
    pick: (category) => {
      const target = jumpTargetOf(state.run, category.keys);
      if (target === undefined) return;
      state.jumpTo(target);
      setShown(false);
      category.onPick?.();
    },
    hide,
    titleRef,
  };
}

/** What the host's `renderStep` gets: the run's verbs, `busy`, and the renderer's props for its title. */
export function stepApiOf<I extends SequenceItem, R, P>(
  state: SequenceRun<I, R>,
  titleProps: P,
): SequenceStepApiBase<R> & { titleProps: P } {
  return { resolve: state.resolve, skip: state.skip, back: state.back, jumpTo: state.jumpTo, busy: state.busy, titleProps };
}

interface HeaderInputs<I extends SequenceItem, R, T> {
  props: SequenceRunProps<I, R>;
  state: SequenceRun<I, R>;
  current: I | undefined;
  overview: OverviewState<T>;
  titleId: string;
}

/** The header's words and buttons on the screen showing. */
export interface SequenceHeaderScreen<T> {
  label: string;
  progress: number;
  /** Absent: no back button (intro, first step, or the host turned it off). */
  back?: { label: string; accessible?: string; onClick: () => void; disabled: boolean };
  /** "Ver todos (N)": a text button between the label and close. */
  seeAll?: { label: string; onClick: () => void; disabled: boolean };
  /** The overview's title, drawn in the label's place and naming the dialog. */
  title?: { id: string; text: string; ref: React.RefObject<T | null> };
}

/** The header's back, "Ver todos" and label — or, over the overview, its title and close alone. */
export function headerOf<I extends SequenceItem, R, T>(inputs: HeaderInputs<I, R, T>): SequenceHeaderScreen<T> {
  const { props, state, current, overview, titleId } = inputs;
  const run = state.run;
  const base = { label: headerLabelOf(props, run, current), progress: props.intro ? 0 : progressOf(run) };
  if (overview.shown && props.overview) {
    return { ...base, title: { id: titleId, text: props.overview.title, ref: overview.titleRef } };
  }
  return { ...base, back: backOf(props, state), seeAll: overview.button };
}

/**
 * With `done: null`, the run's end closes the resolver: `onClose(summary)`
 * once, when the queue runs out while it is open and past the intro. Returns
 * whether the run has ended that way, so the dialog starts closing in the same
 * render (and keeps its last screen for the exit, see `useExitScreen`).
 *
 * `fired` makes it once per ending: StrictMode replays a mount's effects, and
 * a resolver mounted open over an empty queue would otherwise close twice. It
 * resets when the run is live again (a reopening, a queue that grew back).
 */
function useCloseAtEnd(ended: boolean, close: () => void): boolean {
  const closeRef = useRef(close);
  const fired = useRef(false);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    if (!ended) {
      fired.current = false;
      return;
    }
    if (fired.current) return;
    fired.current = true;
    closeRef.current();
  }, [ended]);
  return ended;
}

export interface Screen<T> {
  header: SequenceHeaderScreen<T>;
  body: React.JSX.Element;
}

/**
 * What the dialog shows. While a step is on screen, that screen — and it is
 * kept: when the run ends with `done: null` the dialog closes in that same
 * render, and its exit transition (a fade, the sheet sliding down) plays over
 * the LAST step as it was — its label, Back, progress and body — rather than
 * an empty, collapsed "done" paper — also once the host turns `open` off from
 * `onClose`. Back is inert during the exit.
 */
export function useExitScreen<T>(
  live: Screen<T>,
  input: { open: boolean; hasStep: boolean; closesAtEnd: boolean },
): Screen<T> {
  const { open, hasStep, closesAtEnd } = input;
  const last = useRef<Screen<T> | null>(null);
  const wasOpen = useRef(open);
  // A new opening is a new run: the last one's screen is not kept into it.
  if (open && !wasOpen.current) last.current = null;
  wasOpen.current = open;
  if (!closesAtEnd) return live;
  if (open && hasStep) {
    last.current = live;
    return live;
  }
  // Ended (or closed by the host after `onClose`): the exit plays over the last step.
  const kept = last.current;
  if (!kept) return live;
  const { header } = kept;
  if (!header.back) return kept;
  return { ...kept, header: { ...header, back: { ...header.back, onClick: () => undefined } } };
}

export interface RunEnding<I extends SequenceItem> {
  current: I | undefined;
  close: () => void;
  /** The run ended with `done: null`: the dialog is closing. */
  ended: boolean;
  /** The kept last step is playing its exit. */
  exiting: boolean;
}

export function useRunEnding<I extends SequenceItem, R>(
  props: SequenceRunProps<I, R>,
  state: SequenceRun<I, R>,
): RunEnding<I> {
  const { open, onClose, intro } = props;
  const { run } = state;
  const current = intro ? undefined : currentOf(run);
  const close = (): void => onClose(summaryOf(run));
  const closesAtEnd = props.done === null && !intro;
  const ended = useCloseAtEnd(open && closesAtEnd && !current, close);
  return { current, close, ended, exiting: ended || (!open && closesAtEnd) };
}
