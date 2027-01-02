/** How a severity and a pulse are drawn, in the shared components' own words, for the button, its "+N" and the tab. */
import type { GrowingHaloOptions } from '@12-apps/ui/box-extras';
import type { DraggableLook } from '@12-apps/ui/utility/Draggable';

import type { AttentionPulse, AttentionSeverity } from '../core';

/** The palette role a severity is painted in. */
export const roleOf = (severity: AttentionSeverity): 'success' | 'warning' => (severity === 'calm' ? 'success' : 'warning');

/** The fill of a severity: its role, and past the whole budget a step deeper than late. */
export const fillFor = (severity: AttentionSeverity): { readonly bg: ReturnType<typeof roleOf>; readonly bgStep: NonNullable<DraggableLook['bgStep']> } => ({
  bg: roleOf(severity),
  bgStep: severity === 'spent' ? 'deep' : 'main',
});

/** That same colour as a word or an edge on a ball that is white by day and by night. */
export const onWhiteFor = (severity: AttentionSeverity): 'onWhite' | 'deepOnWhite' => (severity === 'spent' ? 'deepOnWhite' : 'onWhite');

/** How its halos ask for the eye, and `null` for one that stays still. */
export const HALO_PACE: Record<AttentionPulse, NonNullable<GrowingHaloOptions['pace']> | null> = {
  still: null,
  soft: 'soft',
  strong: 'strong',
  spent: 'urgent',
};
