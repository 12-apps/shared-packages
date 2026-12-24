import type { CategorySelectCopy, CepFieldCopy } from '../../../../copy';
import type { CategorySelectOption } from '../../CategorySelect/CategorySelect.types';
import type { CepAddress } from '../../CepField/CepField.base';
import type { InputSize } from '../../Input/Input.base';
import type { SelectOption } from '../../Select/Select.base';
import type { ToggleOption } from '../../ToggleGroup/ToggleGroup.base';

/** THE PROPS BOTH RENDERERS TAKE: no MUI and no react-native here. */

/** Props for the `total-form` {@link SelectField}. */
export interface SelectFieldProps {
  /** Field name; also the key into the form's values/errors. */
  name: string;
  /** Selectable options. */
  options: SelectOption[];
  /** Optional visible label rendered above the select. */
  label?: string;
  /** Placeholder shown when no option is selected. */
  placeholder?: string;
  /**
   * Ids of the caller's own description for the select (a hint, say). They
   * stay first; the error message's id is added after them while it shows.
   */
  'aria-describedby'?: string;
}

/** Props for the `total-form` {@link ToggleField}. */
export interface ToggleFieldProps {
  /** Field name; also the key into the form's values/errors. */
  name: string;
  /** The mutually-exclusive options (one is always selected). */
  options: ToggleOption[];
  /** Optional visible label rendered above the toggle. */
  label?: string;
  /**
   * Ids of the caller's own description for the group (a hint, say). They
   * stay first; the error message's id is added after them while it shows.
   */
  'aria-describedby'?: string;
}

/** Props for the `total-form` {@link CategoryField}. */
export interface CategoryFieldProps {
  /** The picker's words. REQUIRED — this package ships no default copy. */
  copy: CategorySelectCopy;
  /** Field name; also the key into the form's values/errors. */
  name: string;
  /** The categories to choose from, flat, each carrying its `parentId`. */
  options: CategorySelectOption[];
  /** Optional visible label rendered above the control. */
  label?: string;
  /** Placeholder shown while nothing is chosen. */
  placeholder?: string;
  /** Lets a top-level category be chosen in its own right (default: `true`). */
  allowParentSelection?: boolean;
}

/** The resolved address parts a form can receive. */
export type CepPart = 'street' | 'neighborhood' | 'city' | 'state';

/**
 * Which form field receives each resolved part. Omit a part to leave it alone —
 * a form with no bairro column simply doesn't map `neighborhood`.
 */
export type CepFills = Partial<Record<CepPart, string>>;

/** What the `total-form` `CepField` takes on both renderers. */
export interface CepFieldBoundProps {
  /** The lookup status wording. REQUIRED — no default copy. */
  copy: CepFieldCopy;
  /** Field name; also the key into the form's values/errors. */
  name: string;
  /** Optional visible label. Defaults to `CEP`. */
  label?: string;
  /** Resolve a complete CEP. Omit for a masked input with no lookup. */
  lookup?: (cep: string) => Promise<CepAddress | null>;
  /** Maps each resolved address part onto a field in THIS form. */
  fills?: CepFills;
  /** Milliseconds to wait after the last keystroke before looking up. */
  debounceMs?: number;
  /** The input's size — the same scale, and box heights, as `Input`. Defaults to `md`. */
  size?: InputSize;
  /** `above` (default) stacks the label over the box; `inside` floats it in the box like `Input`. */
  labelPlacement?: 'above' | 'inside';
}
