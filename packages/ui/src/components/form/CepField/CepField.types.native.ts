import type { TextInputProps } from 'react-native';

import type { CepFieldBaseProps } from './CepField.base';
import type { InputProps } from '../Input/Input.types.native';

export type { CepAddress, CepLookupStatus } from './CepField.base';

/**
 * The native `CepField`'s props: the shared contract. `passwordManagers` is web
 * only: it writes `data-*` attributes on an `<input>`.
 */
export interface CepFieldProps extends CepFieldBaseProps {
  /**
   * What the keyboard may offer to fill in. Defaults to `postal-code`, the
   * person's own CEP; pass `off` on a form for somebody else's address
   * (FUT-4140).
   */
  autoComplete?: TextInputProps['autoComplete'];
  /** Read after the error or the status line, as the hint a `Tooltip` around the field hands it. */
  accessibilityHint?: string;
  /** A handle on the text field itself. */
  inputRef?: InputProps['inputRef'];
  /** What the keyboard's own key says, and what it does when it is pressed. */
  enterKeyHint?: TextInputProps['enterKeyHint'];
  onSubmitEditing?: TextInputProps['onSubmitEditing'];
}
