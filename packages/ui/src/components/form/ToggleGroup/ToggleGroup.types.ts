import type { ToggleButtonGroupProps } from '@mui/material/ToggleButtonGroup/index.js';

import type { ToggleGroupBaseProps } from './ToggleGroup.base';

export type { ToggleGroupBaseProps, ToggleGroupLook, ToggleGroupTone, ToggleLabelWeight, ToggleOption } from './ToggleGroup.base';

/**
 * The web `ToggleGroup`: the shared contract, plus what MUI's
 * `ToggleButtonGroup` accepts that the contract does not already name —
 * `onChange(event, value)` among them, and `sx`, the web's escape hatch.
 */
export interface ToggleGroupProps
  extends ToggleGroupBaseProps,
    Omit<ToggleButtonGroupProps, 'color' | 'size' | 'value' | keyof ToggleGroupBaseProps> {
  value?: ToggleGroupBaseProps['value'];
}
