import type * as React from 'react';

import type { SequenceItem, SequenceResolverBaseProps, SequenceStepApiBase } from './SequenceResolver.base';

export type {
  SequenceAction,
  SequenceCategory,
  SequenceDone,
  SequenceIntro,
  SequenceItem,
  SequenceOverview,
  SequenceOverviewCategory,
  SequenceResolveOptions,
  SequenceResolverBaseProps,
  SequenceResolverLabels,
  SequenceStep,
  SequenceStepApiBase,
  SequenceSummary,
} from './SequenceResolver.base';

/** What `renderStep` gets on the web: the run's verbs and its state, and the props for the step's title. */
export interface SequenceStepApi<R> extends SequenceStepApiBase<R> {
  /**
   * Spread on the step's TITLE — the item's name, first and large. It names
   * the dialog (`aria-labelledby`) and takes focus on every advance.
   */
  titleProps: {
    id: string;
    tabIndex: -1;
    ref: React.RefCallback<HTMLElement>;
  };
}

/** The web resolver's props: the shared ones, with the web's {@link SequenceStepApi}. */
export type SequenceResolverProps<I extends SequenceItem = SequenceItem, R = unknown> = SequenceResolverBaseProps<
  I,
  R,
  SequenceStepApi<R>
>;
