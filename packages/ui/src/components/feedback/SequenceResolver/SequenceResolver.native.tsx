import React, { useCallback, useId, useRef } from 'react';
import { useWindowDimensions, type Text as RNText } from 'react-native';

import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { summaryOf } from './sequence-model';
import { ResolverFrame } from './SequenceResolver.frame.native';
import { SEQUENCE_METRICS } from './SequenceResolver.metrics';
import { SequenceOverviewBody } from './SequenceResolver.overview.native';
import { SequenceDoneBody, SequenceIntroBody, SequenceStepBody, type Focusable } from './SequenceResolver.parts.native';
import {
  headerOf,
  stepApiOf,
  useOverview,
  useRunEnding,
  type OverviewState,
} from './SequenceResolver.run';
import type { SequenceItem, SequenceResolverProps, SequenceStep, SequenceStepApi } from './SequenceResolver.types.native';
import { useSequenceRun, type SequenceRun } from './useSequenceRun';

interface BodyProps<I extends SequenceItem, R> {
  props: SequenceResolverProps<I, R>;
  state: SequenceRun<I, R>;
  current: I | undefined;
  /** The step on screen, rendered once by the resolver (it also reads `canGoBack` from it). */
  step: SequenceStep | undefined;
  overview: OverviewState<RNText>;
  titleId: string;
  stepTitleRef: React.RefObject<Focusable | null>;
  touch: boolean;
  testId: string;
  close: () => void;
}

function StepScreen<I extends SequenceItem, R>(body: BodyProps<I, R>): React.JSX.Element | null {
  const { props, state, current, step, overview, stepTitleRef, touch, testId } = body;
  if (!current || !step) return null;
  return (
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
  );
}

/** The intro, the step on screen (under the overview, when shown), or the end screen. */
function SequenceBody<I extends SequenceItem, R>(body: BodyProps<I, R>): React.JSX.Element {
  const { props, state, current, step, overview, titleId, touch, testId, close } = body;
  if (props.intro) {
    return <SequenceIntroBody intro={props.intro} titleId={titleId} testId={testId} screenKey="intro" />;
  }
  const overviewShown = overview.shown && props.overview !== undefined;
  if (overviewShown || (current && step)) {
    // One tree in both cases, the step always second: it stays mounted under the
    // overview, so a half-filled answer survives "continue".
    return (
      <>
        {overviewShown && props.overview ? (
          <SequenceOverviewBody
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
        ) : null}
        <StepScreen {...body} />
      </>
    );
  }
  // `done: null`: no end screen — the dialog has closed with the run.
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
 * replaced step by step — the native build of the web's resolver, with the
 * same contract (`SequenceResolver.base.ts`). Below `sm` it is the bottom
 * sheet, from `sm` the centred dialog; the chrome stays put and the body
 * scrolls. `renderStep` gets `titleProps` for a react-native `Text`.
 */
export function SequenceResolver<I extends SequenceItem, R = unknown>(
  props: SequenceResolverProps<I, R>,
): React.JSX.Element {
  const { open, intro, labels } = props;
  const testId = props.dataTestId ?? 'sequence-resolver';
  const theme = useUiTheme();
  const { width } = useWindowDimensions();
  const touch = width < theme.breakpoints[SEQUENCE_METRICS.sheetBreakpoint];
  const titleId = `${useId()}-title`;
  const stepTitleRef = useRef<Focusable | null>(null);
  const titleRef = useCallback((node: Focusable | null) => {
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
  const overview = useOverview<I, R, RNText>(props, state, current, open);
  // Under the overview the step is kept but hidden, and the overview's title names the dialog.
  const id = overview.shown ? `${titleId}-kept` : titleId;
  const titleProps = { nativeID: id, id, role: 'heading', accessible: true, tabIndex: -1, ref: titleRef } as const;
  const api: SequenceStepApi<R> = stepApiOf(state, titleProps);
  const step = current ? props.renderStep(current, api) : undefined;
  stepAllowsBack.current = step?.canGoBack !== false;
  const screen = {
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
  };

  return (
    <ResolverFrame
      shown={open && !ending.ended}
      touch={touch}
      titleId={titleId}
      testId={testId}
      labels={labels}
      screen={screen}
      close={close}
    />
  );
}

// A modal: it sits in a row's flow as nothing, as the native Dialog does.
(SequenceResolver as InlineLevel).inlineLevel = true;
