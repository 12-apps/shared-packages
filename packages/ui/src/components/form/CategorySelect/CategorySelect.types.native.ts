import type { Ref } from 'react';

import type * as shared from './CategorySelect.types';
import type { Focusable } from '../../utility/TopLayer/TopLayer.base';

export type { CategoryGroup, CategorySelectionChip, CategorySelectOption } from './CategorySelect.types';

/** What only the native control takes. */
interface CategorySelectNativeProps {
  /** Focuses the trigger. A disabled control does not take the focus. */
  inputRef?: Ref<Focusable>;
}

export type CategorySelectBaseProps = shared.CategorySelectBaseProps & CategorySelectNativeProps;
export type CategoryMultiSelectProps = shared.CategoryMultiSelectProps & CategorySelectNativeProps;
export type CategorySingleSelectProps = shared.CategorySingleSelectProps & CategorySelectNativeProps;
/** The native `CategorySelect`'s props: the web's, and a handle on the trigger. */
export type CategorySelectProps = CategoryMultiSelectProps | CategorySingleSelectProps;
