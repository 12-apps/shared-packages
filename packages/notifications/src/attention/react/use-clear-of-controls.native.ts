/**
 * Where an opened dock lands on a PHONE: where it was put. `use-clear-of-controls.ts` is the browser's.
 *
 * A device has no tree of elements to ask for the controls under the dock, so nothing is moved; the reader
 * drags it off what it covers.
 */
import type { AttentionDockPosition } from './preferences';

const placeNothing = (): void => undefined;

type OnClear = ((position: AttentionDockPosition) => void) | undefined;

export const useClearOfControls: (side: 'left' | 'right', onClear: OnClear) => (dock: unknown) => void = () => placeNothing;
