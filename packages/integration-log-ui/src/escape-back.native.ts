import { useEscapeKey } from '@12-apps/ui/utility/TopLayer';

/**
 * A device's Escape is Android's Back: while the detail covers the list it
 * closes the detail, and the navigator under the screen does not go back too.
 */
export function useEscapeBack(back: (() => void) | undefined): void {
  useEscapeKey(() => back?.(), { active: back !== undefined });
}
