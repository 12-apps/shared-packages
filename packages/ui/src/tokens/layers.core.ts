/**
 * The stack's own z-index ladder, with no renderer in it: the native stack
 * (`modal-stack.core`) reads these too, so they cannot sit next to
 * `./layers.ts`'s MUI theme type. `./layers.ts` re-exports them.
 */

/** The z-index `StackedModal` gives the FIRST panel in a stack. */
export const MODAL_STACK_BASE_Z_INDEX = 1300;

/** How much higher each panel stacked on top of another one sits. */
export const MODAL_STACK_Z_INDEX_STEP = 10;
