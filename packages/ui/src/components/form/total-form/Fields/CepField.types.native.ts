import type { CepFieldBoundProps } from './Fields.base';
import type { CepFieldProps as BaseCepFieldProps } from '../../CepField/CepField.types.native';

/** Props for the `total-form` `CepField`. */
export interface CepFieldProps extends CepFieldBoundProps {
  /** What the keyboard may offer to fill in. Defaults to `postal-code`; pass `off` for somebody else's address (FUT-4140). */
  autoComplete?: BaseCepFieldProps['autoComplete'];
}
