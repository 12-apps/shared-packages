'use client';

import { useTheme } from '@mui/material/styles/index.js';
import useMediaQuery from '@mui/material/useMediaQuery/index.js';
import React, { useCallback, useId, useRef } from 'react';

import { summaryOf } from './sequence-model';
import {
  SequenceDoneBody,
  SequenceIntroBody,
  SequenceStepBody,
} from './SequenceResolver.parts';
import { SequenceOverviewBody } from './SequenceResolver.overview';
import { ResolverFrame } from './SequenceResolver.frame';
import { SEQUENCE_METRICS } from './SequenceResolver.metrics';
import {
  headerOf,
  stepApiOf,
  useExitScreen,
  useOverview,
  useRunEnding,
  type OverviewState,
} from './SequenceResolver.run';
import type { SequenceItem, SequenceResolverProps, SequenceStep, SequenceStepApi } from './SequenceResolver.types';
import { useSequenceRun, type SequenceRun } from './useSequenceRun';

interface BodyProps<I extends SequenceItem, R> {
  props: SequenceResolverProps<I, R>;
  state: SequenceRun<I, R>;
  current: I | undefined;
  /** The step on screen, rendered once by the resolver (it also reads `canGoBack` from it). */
  step: SequenceStep | undefined;
  overview: OverviewState<HTMLHeadingElement>;
  titleId: string;
  stepTitleRef: React.RefObject<HTMLElement | null>;
  touch: boolean;
  testId: string;
  close: () => void;
}

/** The intro, the step on screen, or the end screen. */
function SequenceBody<I extends SequenceItem, R>(body: BodyProps<I, R>): React.JSX.Element {
  const { props, state, current, step, overview, titleId, stepTitleRef, touch, testId, close } = body;
  if (props.intro) {
    return <SequenceIntroBody intro={props.intro} titleId={titleId} testId={testId} screenKey="intro" />;
  }
  const stepBody =
    current && step ? (
      <SequenceStepBody
        key={`step:${current.key}`}
        step={step}
        skip={{ label: props.labels.skip, onClick: state.skip }}
        busy={state.busy}
        error={state.error}
        touch={touch}
        testId={testId}
        screenKey={`step:${current.key}`}
        titleRef={stepTitleRef}
        hidden={overview.shown}
      />
    ) : null;
  if (overview.shown && props.overview) {
    // The step stays mounted under the overview, so a half-filled answer survives "continue".
    return (
      <>
        <SequenceOverviewBody
          key="overview"
          categories={props.overview.categories}
          canPick={overview.canPick}
          onPick={overview.pick}
          pickLabel={props.overview.pickLabel}
          continueLabel={props.overview.continueLabel}
          onContinue={overview.hide}
          titleRef={overview.titleRef}
          touch={touch}
          testId={testId}
        />
        {stepBody}
      </>
    );
  }
  if (stepBody) return <>{stepBody}</>;
  // `done: null`: no end screen — the resolver is closing over its last step (see `useExitScreen`).
  if (props.done === null) return <></>;
  const summary = summaryOf(state.run);
  return (
    <SequenceDoneBody
      done={typeof props.done === 'function' ? props.done(summary) : props.done}
      titleId={titleId}
      error={state.error}
      touch={touch}
      onConfirm={close}
      testId={testId}
      screenKey="done"
    />
  );
}

/**
 * Resolve a queue of problems one at a time, in ONE dialog whose body is
 * replaced step by step: a header with "‹ Back", the step's label and close,
 * a progress bar, the host's step, and an end screen (FUT-3671) — or none,
 * with `done: null`: the run's end closes it (FUT-3833).
 *
 * A centred `Dialog` from the `sm` breakpoint up; the `Dialog` bottom-sheet
 * variant, flush with the screen's edges, below it, never taller than 95% of the viewport. Either
 * way the paper scrolls inside the viewport, so a long step is never cut off.
 *
 * The component owns the run — which step is on screen, what was answered or
 * skipped, where Back returns to — and nothing about the domain: every step
 * body, every word and every server call is the host's.
 */
export function SequenceResolver<I extends SequenceItem, R = unknown>(
  props: SequenceResolverProps<I, R>,
): React.JSX.Element {
  const { open, intro, labels } = props;
  const testId = props.dataTestId ?? 'sequence-resolver';
  const theme = useTheme();
  const touch = useMediaQuery(theme.breakpoints.down(SEQUENCE_METRICS.sheetBreakpoint));
  const titleId = `${useId()}-title`;
  const stepTitleRef = useRef<HTMLElement | null>(null);
  const titleRef = useCallback((node: HTMLElement | null) => {
    stepTitleRef.current = node;
  }, []);

  // Read when an answer is recorded: the step on screen's own `canGoBack`.
  const stepAllowsBack = useRef(true);
  const state = useSequenceRun<I, R>({
    open,
    active: open && !intro,
    queue: props.queue,
    initialKey: props.initialKey,
    onBack: props.onBack,
    failed: labels.failed,
    stepAllowsBack: () => stepAllowsBack.current,
  });
  const ending = useRunEnding(props, state);
  const { current, close } = ending;
  const overview = useOverview<I, R, HTMLHeadingElement>(props, state, current, open);
  // Under the overview the step is kept but hidden, and the overview's title names the dialog.
  const titleProps = { id: overview.shown ? `${titleId}-kept` : titleId, tabIndex: -1, ref: titleRef } as const;
  const api: SequenceStepApi<R> = stepApiOf(state, titleProps);
  const step = current ? props.renderStep(current, api) : undefined;
  stepAllowsBack.current = step?.canGoBack !== false;
  const screen = useExitScreen(
    {
      header: headerOf({ props, state, current, overview, titleId }),
      body: (
        <SequenceBody
          props={props}
          state={state}
          current={current}
          step={step}
          overview={overview}
          titleId={titleId}
          stepTitleRef={stepTitleRef}
          touch={touch}
          testId={testId}
          close={close}
        />
      ),
    },
    { open, hasStep: current !== undefined && step !== undefined, closesAtEnd: props.done === null && !intro },
  );

  return (
    <ResolverFrame
      shown={open && !ending.ended}
      exiting={ending.exiting}
      touch={touch}
      titleId={titleId}
      testId={testId}
      labels={labels}
      screen={screen}
      close={close}
    />
  );
}
