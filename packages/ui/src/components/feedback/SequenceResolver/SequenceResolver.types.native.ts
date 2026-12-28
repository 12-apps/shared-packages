import type * as React from 'react';
import type { Text, View } from 'react-native';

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

/** What `renderStep` gets on native: the run's verbs and its state, and the props for the step's title. */
export interface SequenceStepApi<R> extends SequenceStepApiBase<R> {
  /**
   * Spread on the step's TITLE (a `Text`) — the item's name, first and large.
   * It names the dialog (`aria-labelledby` on the `Modal`), is a heading to a
   * screen reader, and takes focus on every advance.
   */
  titleProps: {
    nativeID: string;
    id: string;
    role: 'heading';
    /** Android makes a `Text` an accessibility element only with this (iOS always). */
    accessible: true;
    /** A focus target that is no tab stop, in a browser (react-native-web). */
    tabIndex: -1;
    ref: React.RefCallback<Text | View>;
  };
}

/** The native resolver's props: the shared ones, with the native {@link SequenceStepApi}. */
export type SequenceResolverProps<I extends SequenceItem = SequenceItem, R = unknown> = SequenceResolverBaseProps<
  I,
  R,
  SequenceStepApi<R>
>;
