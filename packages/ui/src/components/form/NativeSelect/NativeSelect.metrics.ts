import type { NativeSelectSize } from './NativeSelect.base';

export const NATIVE_SELECT_TEST_ID = 'native-select';
export const NATIVE_SELECT_SIZE: NativeSelectSize = 'md';
/** What a finger needs, in design px, the shared tap floor: MUI's small field is 37. */
export { TAP_FLOOR_PX as NATIVE_SELECT_MIN_HEIGHT } from '../../../platform/tap-reach';

/** React Native's floor for a field that is not full width, in px: room for its arrow and the start of the value. */
export const NATIVE_SELECT_MIN_WIDTH = 160;
