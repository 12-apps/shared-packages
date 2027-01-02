/** How a severity and a pulse are drawn, in the shared components' own words, for the button, its "+N" and the tab. */
import type { GrowingHaloOptions } from '@12-apps/ui/box-extras';

import type { AttentionPulse, AttentionSeverity } from '../core';

/** The palette role a severity is painted in. */
export const roleOf = (severity: AttentionSeverity): 'success' | 'warning' => (severity === 'calm' ? 'success' : 'warning');

/** How its halos ask for the eye, and `null` for one that stays still. */
export const HALO_PACE: Record<AttentionPulse, NonNullable<GrowingHaloOptions['pace']> | null> = {
  still: null,
  soft: 'soft',
  strong: 'strong',
  spent: 'urgent',
};
