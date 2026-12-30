import type { Theme } from '@mui/material/styles/index.js';
import type { ToggleButtonGroupProps } from '@mui/material/ToggleButtonGroup/index.js';

import type { ToggleGroupBaseProps } from './ToggleGroup.base';

export type { ToggleGroupBaseProps, ToggleGroupLook, ToggleGroupTone, ToggleLabelWeight, ToggleOption } from './ToggleGroup.base';

/** `tinted` (`@12-apps/ui/toggle-group-extras`): pass it to `selection` as it is. */
export type ToggleGroupTint = (theme: Theme, palette: { main: string; dark: string }) => Record<string, unknown>;

/**
 * The web `ToggleGroup`: the shared contract, plus what MUI's
 * `ToggleButtonGroup` accepts that the contract does not already name —
 * `onChange(event, value)` among them, and `sx`, the web's escape hatch.
 */
export interface ToggleGroupProps
  extends ToggleGroupBaseProps<ToggleGroupTint>,
    Omit<ToggleButtonGroupProps, 'color' | 'size' | 'value' | keyof ToggleGroupBaseProps> {
  value?: ToggleGroupBaseProps['value'];
}
