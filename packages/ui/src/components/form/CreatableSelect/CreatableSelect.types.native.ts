import type { CreatableSelectBaseProps } from './CreatableSelect.base';

export type { CreatableSelectOption } from './CreatableSelect.base';

/** The native `CreatableSelect`'s props: the shared contract, and the words this renderer needs besides. */
export interface CreatableSelectProps extends CreatableSelectBaseProps {
  /** What a screen reader calls the button that empties the field, e.g. `Limpar`. The English "delete" when not passed. */
  clearLabel?: string;
  /**
   * What a screen reader is told of how many rows the list has, the create row
   * included, before the one under the cursor: `(n) => `${n} opções``. The
   * number alone when not passed.
   */
  countLabel?: (count: number) => string;
  /**
   * The spinner's name, and the line the list shows while `loading` with no
   * option yet. Not passed, the spinner is the English "loading" and the list
   * shows no line.
   */
  loadingLabel?: string;
  /** Read after the error, as the hint a `Tooltip` around the field hands it. */
  accessibilityHint?: string;
}
