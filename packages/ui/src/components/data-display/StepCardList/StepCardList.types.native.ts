import type { StepCardListBaseProps } from './StepCardList.base';

export type { StepCardItem, StepCardListBaseProps, StepCardState } from './StepCardList.base';

/**
 * The native `StepCardList`: the shared contract, plus React Native's own
 * `testID` (an alias of `dataTestId`). The web's `reveal` and `revealWatch`
 * scroll a browser page past its sticky bars, which a device does not have:
 * they are not part of the native props (see `NATIVE-NOTES.md`).
 */
export interface StepCardListProps extends StepCardListBaseProps {
  testID?: string;
}
